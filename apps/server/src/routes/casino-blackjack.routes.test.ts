// Blackjack over HTTP (#848): hidden from all but admins while its flag is off,
// a repeated bet or move takes the coins once, and the hidden card of the
// dealer, the deck and the seed of an open round are in no answer.
import { beforeEach, describe, expect, test } from "bun:test";

import type {
	BlackjackVerification,
	BlackjackView,
} from "@hype/contracts/blackjack";
import { CasinoTableRoundModel, mongoose } from "@hype/db";

import { stackDeck } from "../services/casino/blackjack-test-deck";
import { buildTestClient, errorCode } from "../services/casino/test-app";
import {
	clearCollections,
	giveRole,
	makeUser,
	profileOf,
	setupTestDb,
	testDbUrl,
} from "../services/casino/test-helpers";
import { clearCache } from "../services/stats/cache";

process.env.DATABASE_URL = testDbUrl("routes_blackjack");
process.env.JOBS_ENABLED = "false";
const { casinoBlackjackRoutes } = await import("./casino-blackjack");
const { playDueRounds } = await import("../services/casino/blackjack");
const { setFlag } = await import("../services/core/flags");
const { get, post } = await buildTestClient("/api/casino/blackjack", (app) => {
	app.route("/api/casino/blackjack", casinoBlackjackRoutes);
});

const setBlackjack = (on: boolean) =>
	setFlag("blackjack", on, new mongoose.Types.ObjectId());

setupTestDb("routes_blackjack");
beforeEach(async () => {
	await clearCollections();
	clearCache();
	await setBlackjack(true);
});

const OPEN = { status: "open", table: "scrap" } as const;

const table = async (user?: string) =>
	(await (await get("?table=scrap", user)).json()) as BlackjackView;

const bet = (round: number, coins = 10) => ({ coins, round, table: "scrap" });

const minutesFromNow = (minutes: number) =>
	new Date(Date.now() + minutes * 60_000);

/** A player with 100 coins and 10 on the round, which is dealt these cards. */
async function seated(
	cards: Parameters<typeof stackDeck>[0],
	role: "admin" | "user" = "user"
) {
	const user = await makeUser({ luckycoins: 100 });
	await giveRole(user, role);
	const { round } = await table(user.id);
	expect((await post("/bets", user.id, bet(round.number))).status).toBe(200);
	await CasinoTableRoundModel.updateOne(OPEN, {
		$set: {
			closesAt: new Date(Date.now() - 1000),
			result: stackDeck(cards),
		},
	});
	await playDueRounds();
	return user;
}

describe("the flag", () => {
	test("while it is off every route answers 404", async () => {
		await setBlackjack(false);
		const user = await makeUser({ luckycoins: 100 });
		const mod = await makeUser({ luckycoins: 100 });
		await giveRole(mod, "mod");
		const paths = ["", "/history", "/mine", `/verify?hash=${"a".repeat(64)}`];
		for (const path of paths) {
			for (const viewer of [user.id, mod.id, undefined]) {
				// biome-ignore lint/performance/noAwaitInLoops: sequential reads
				const res = await get(path, viewer);
				expect(res.status).toBe(404);
				expect(await errorCode(res)).toBe("NOT_FOUND");
			}
		}
		const move = { move: "stand", round: 1, step: 1, table: "scrap" };
		for (const { id } of [user, mod]) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential writes
			expect((await post("/bets", id, bet(1))).status).toBe(404);
			expect((await post("/moves", id, move)).status).toBe(404);
			expect((await profileOf(id))?.luckycoins).toBe(100);
		}
	});

	const CARDS = { dealer: "Ts 7c", seats: ["Th 9h"] };

	test("while it is off an admin plays a round, and it is paid", async () => {
		await setBlackjack(false);
		const admin = await seated(CARDS, "admin");
		const { round } = await table(admin.id);
		const move = { move: "stand", round: round.number, table: "scrap" };
		const stand = { ...move, step: round.step };
		expect((await post("/moves", admin.id, stand)).status).toBe(200);
		// 19 against 17.
		expect((await profileOf(admin.id))?.luckycoins).toBe(110);
		const paths = ["/history?table=scrap", "/mine"];
		for (const path of [...paths, `/verify?hash=${round.hash}`]) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential reads
			const res = await get(path, admin.id);
			expect(res.status).toBe(200);
			expect(res.headers.get("cache-control")).toBe("private, no-store");
		}
	});

	test("a round staff left open is played to its end and paid", async () => {
		await setBlackjack(false);
		const admin = await seated(CARDS, "admin");
		await giveRole(admin, "user");
		expect((await get("?table=scrap", admin.id)).status).toBe(404);
		for (const minutes of [1, 2, 3]) {
			// biome-ignore lint/performance/noAwaitInLoops: one step after the other
			await playDueRounds(minutesFromNow(minutes));
		}
		expect((await profileOf(admin.id))?.luckycoins).toBe(110);
	});
});

describe("bets", () => {
	test("the same request twice, and twice at once, takes the coins once", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const { round } = await table();
		const key = crypto.randomUUID();
		await Promise.all(
			[1, 2, 3].map(() => post("/bets", user.id, bet(round.number), key))
		);
		const again = await post("/bets", user.id, bet(round.number), key);
		expect(again.status).toBe(200);
		expect((await profileOf(user.id))?.luckycoins).toBe(90);
		expect((await table(user.id)).round.seats[0]?.coins).toBe(10);
	});

	test("a broken amount and a bet over the limit are refused", async () => {
		const user = await makeUser({ luckycoins: 1000 });
		const { number } = (await table()).round;
		const send = (coins: number) => post("/bets", user.id, bet(number, coins));
		expect((await send(1.5)).status).toBe(400);
		expect((await send(-5)).status).toBe(400);
		expect(await errorCode(await send(51))).toBe("BET_LIMIT");
		expect((await profileOf(user.id))?.luckycoins).toBe(1000);
	});

	test("own rounds need a sign-in", async () => {
		expect((await get("/mine")).status).toBe(401);
	});
});

describe("moves", () => {
	test("the same double twice takes the coins once and makes one move", async () => {
		const user = await seated({
			dealer: "Ts 7c",
			draws: "9d",
			seats: ["6h 5h"],
		});
		const { round } = await table(user.id);
		const move = {
			move: "double",
			round: round.number,
			step: round.step,
			table: "scrap",
		};
		const key = crypto.randomUUID();
		expect((await post("/moves", user.id, move, key)).status).toBe(200);
		expect((await post("/moves", user.id, move, key)).status).toBe(200);
		expect((await profileOf(user.id))?.luckycoins).toBe(100 - 20 + 40);
		const late = await post("/moves", user.id, move, crypto.randomUUID());
		expect(late.status).toBe(409);
		expect(await errorCode(late)).toBe("TURN_OVER");
	});
});

describe("secrecy", () => {
	/** Every answer a client can get while a round is open. */
	async function answers(userId: string): Promise<string[]> {
		const paths = ["?table=scrap", "/history", "/mine"];
		const viewers = [userId, undefined];
		const found = await Promise.all(
			paths.flatMap((path) =>
				viewers.map(async (viewer) => await (await get(path, viewer)).text())
			)
		);
		return found;
	}

	async function expectHidden(userId: string, hidden: string) {
		// In quotes: the two letters alone can also be a part of a hash.
		const card = JSON.stringify(hidden);
		const stored = await CasinoTableRoundModel.findOne(OPEN)
			.select("+serverSeed +result")
			.lean();
		const seed = String(stored?.serverSeed);
		expect(seed).toHaveLength(32);
		for (const raw of await answers(userId)) {
			expect(raw).not.toContain(seed);
			expect(raw).not.toContain("serverSeed");
			expect(raw).not.toContain('"result":"');
			expect(raw).not.toContain('"deck"');
			expect(raw).not.toContain('"drawn"');
			expect(raw).not.toContain(card);
			expect(raw).not.toContain(String(stored?.result).slice(0, 12));
		}
		// A read of the row that does not ask for the deck does not get it.
		const row = JSON.stringify(
			await CasinoTableRoundModel.findOne(OPEN).lean()
		);
		expect(row).not.toContain(card);
		expect(row).not.toContain(seed);
	}

	test("the hidden card is in no answer while a player decides", async () => {
		const user = await seated({
			dealer: "Ts 7c",
			draws: "3d 9d",
			seats: ["6h 5h"],
		});
		await expectHidden(user.id, "7c");
		const { round } = await table(user.id);
		expect(round.dealer).toEqual(["Ts"]);
		const move = { round: round.number, step: round.step, table: "scrap" };
		await post("/moves", user.id, { ...move, move: "hit" });
		await expectHidden(user.id, "7c");
		const next = (await table(user.id)).round;
		await post("/moves", user.id, { ...move, move: "stand", step: next.step });
		expect((await table(user.id)).last?.dealer).toEqual(["Ts", "7c"]);
	});

	test("nor while the insurance question is open, whatever the card is", async () => {
		const user = await seated({ dealer: "As Kc", seats: ["Th 9h"] });
		expect((await table()).round.phase).toBe("insurance");
		await expectHidden(user.id, "Kc");
	});

	test("the seed and the deck check out once the round is over", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const { round } = await table();
		await post("/bets", user.id, bet(round.number));
		const stored = await CasinoTableRoundModel.findOne({ number: round.number })
			.select("+serverSeed +result")
			.lean();
		const check = `/verify?hash=${round.hash}`;
		expect((await get(check)).status).toBe(404);
		for (const minutes of [1, 2, 3]) {
			// biome-ignore lint/performance/noAwaitInLoops: one step after the other
			await playDueRounds(minutesFromNow(minutes));
		}
		const proof = (await (await get(check)).json()) as BlackjackVerification;
		expect(proof.serverSeed).toBe(String(stored?.serverSeed));
		expect(proof.deck).toBe(String(stored?.result));
		expect(proof.matches).toBe(true);
	});
});

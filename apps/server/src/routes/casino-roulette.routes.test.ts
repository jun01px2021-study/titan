// Roulette over HTTP (#848): hidden from all but admins while its flag is off,
// a repeated bet request takes the coins once, and the pocket and the seed of
// an open round are in no answer.
import { beforeEach, describe, expect, test } from "bun:test";

import type {
	RouletteVerification,
	RouletteView,
} from "@hype/contracts/roulette";
import { CasinoTableRoundModel, mongoose } from "@hype/db";

import { buildTestClient, errorCode } from "../services/casino/test-app";
import {
	clearCollections,
	giveRole,
	makeUser,
	profileOf,
	setupTestDb,
	testDbUrl,
} from "../services/casino/test-helpers";

process.env.DATABASE_URL = testDbUrl("routes_roulette");
process.env.JOBS_ENABLED = "false";
const { casinoRouletteRoutes } = await import("./casino-roulette");
const { settleDueRounds } = await import("../services/casino/roulette");
const { setFlag } = await import("../services/core/flags");
const { get, post } = await buildTestClient("/api/casino/roulette", (app) => {
	app.route("/api/casino/roulette", casinoRouletteRoutes);
});

const setRoulette = (on: boolean) =>
	setFlag("roulette", on, new mongoose.Types.ObjectId());

setupTestDb("routes_roulette");
beforeEach(async () => {
	await clearCollections();
	await setRoulette(true);
});

const table = async (user?: string) =>
	(await (await get("?table=scrap", user)).json()) as RouletteView;

const red = (round: number, coins = 10) => ({
	bets: [{ coins, spot: "red" }],
	round,
	table: "scrap",
});

describe("the flag", () => {
	test("while it is off every route answers 404", async () => {
		await setRoulette(false);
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
		for (const { id } of [user, mod]) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential writes
			expect((await post("/bets", id, red(1))).status).toBe(404);
			expect((await profileOf(id))?.luckycoins).toBe(100);
		}
	});

	test("while it is off an admin plays a round, and it is paid", async () => {
		await setRoulette(false);
		const admin = await makeUser({ luckycoins: 100 });
		await giveRole(admin, "admin");
		const { round } = await table(admin.id);
		// Every pocket is covered once, so the round pays 36 whatever it is.
		const bets = Array.from({ length: 37 }, (_, pocket) => ({
			coins: 1,
			spot: `straight-${pocket}`,
		}));
		const bet = { bets, round: round.number, table: "scrap" };
		expect((await post("/bets", admin.id, bet)).status).toBe(200);
		expect((await profileOf(admin.id))?.luckycoins).toBe(63);
		// The limits of the table are the ones of players.
		const over = await post("/bets", admin.id, red(round.number, 51));
		expect(await errorCode(over)).toBe("BET_LIMIT");

		// They lose the role with the round still open: no page, but the coins.
		await giveRole(admin, "user");
		expect((await get("?table=scrap", admin.id)).status).toBe(404);
		await settleDueRounds(new Date(Date.now() + 60_000));
		expect((await profileOf(admin.id))?.luckycoins).toBe(99);

		await giveRole(admin, "admin");
		for (const path of ["/history?table=scrap", "/mine"]) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential reads
			expect((await get(path, admin.id)).status).toBe(200);
		}
		// Public once the game is out; in a trial no shared cache may keep it.
		const check = await get(`/verify?hash=${round.hash}`, admin.id);
		expect(check.status).toBe(200);
		expect(check.headers.get("cache-control")).toBe("private, no-store");
		await setRoulette(true);
		const open = await get(`/verify?hash=${round.hash}`);
		expect(open.headers.get("cache-control")).toContain("public");
	});
});

describe("bets", () => {
	test("the same request twice takes the coins once", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const { round } = await table();
		const key = crypto.randomUUID();
		const first = await post("/bets", user.id, red(round.number), key);
		expect(first.status).toBe(200);
		const again = await post("/bets", user.id, red(round.number), key);
		expect(again.status).toBe(200);
		expect((await profileOf(user.id))?.luckycoins).toBe(90);
		expect((await table(user.id)).mine?.coins).toBe(10);
	});

	test("the same request twice at once takes the coins once", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const { round } = await table();
		const key = crypto.randomUUID();
		await Promise.all(
			[1, 2, 3].map(() => post("/bets", user.id, red(round.number), key))
		);
		expect((await profileOf(user.id))?.luckycoins).toBe(90);
	});

	test("a bad spot, a broken amount and a bet over the limit are refused", async () => {
		const user = await makeUser({ luckycoins: 1000 });
		const { number } = (await table()).round;
		const send = (coins: number, spot: string) =>
			post("/bets", user.id, {
				bets: [{ coins, spot }],
				round: number,
				table: "scrap",
			});
		expect((await send(10, "split-1-9")).status).toBe(400);
		expect((await send(1.5, "red")).status).toBe(400);
		expect((await send(-5, "red")).status).toBe(400);
		expect(await errorCode(await send(51, "red"))).toBe("BET_LIMIT");
		expect((await profileOf(user.id))?.luckycoins).toBe(1000);
	});

	test("own rounds need a sign-in", async () => {
		expect((await get("/mine")).status).toBe(401);
	});
});

describe("secrecy", () => {
	test("the seed stays hidden until the spin and checks out after it", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const { round } = await table();
		await post("/bets", user.id, red(round.number));
		const stored = await CasinoTableRoundModel.findOne({ number: round.number })
			.select("+serverSeed +result")
			.lean();
		const seed = String(stored?.serverSeed);
		expect(seed).toHaveLength(32);
		for (const path of ["?table=scrap", "/history", "/mine"]) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential reads
			const raw = await (await get(path, user.id)).text();
			expect(raw).not.toContain(seed);
			expect(raw).not.toContain('"result"');
			expect(raw).not.toContain("serverSeed");
		}
		const check = `/verify?hash=${round.hash}`;
		expect((await get(check)).status).toBe(404);

		await settleDueRounds(new Date(Date.now() + 60_000));
		const proof = (await (await get(check)).json()) as RouletteVerification;
		expect(proof.serverSeed).toBe(seed);
		expect(proof.matches).toBe(true);
		expect(String(proof.pocket)).toBe(String(stored?.result));
	});
});

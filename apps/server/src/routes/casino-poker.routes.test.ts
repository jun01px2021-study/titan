// Poker over HTTP (#848): hidden from all but admins while its flag is off, but
// for the way out; a repeated request takes the coins or makes the move once;
// and the cards of a player, the deck and the seed are in no answer to anybody
// else.
import { beforeEach, describe, expect, test } from "bun:test";

import type {
	PokerCards,
	PokerOwnVerification,
	PokerVerification,
	PokerView,
} from "@hype/contracts/poker";
import { CasinoTableRoundModel, mongoose } from "@hype/db";

import { buildTestClient, errorCode } from "../services/casino/test-app";
import {
	clearCollections,
	giveRole,
	makeUser,
	setupTestDb,
	type TestUser,
	testDbUrl,
} from "../services/casino/test-helpers";
import { clearCache } from "../services/stats/cache";

process.env.DATABASE_URL = testDbUrl("routes_poker");
process.env.JOBS_ENABLED = "false";
const { casinoPokerRoutes } = await import("./casino-poker");
const {
	coinsOf,
	fixDeck,
	headsUp,
	moveInput,
	OPEN,
	seatPlayers,
	stackOf,
	timeUp,
} = await import("../services/casino/poker-test-table");
const { setFlag } = await import("../services/core/flags");
const { get, post } = await buildTestClient("/api/casino/poker", (app) => {
	app.route("/api/casino/poker", casinoPokerRoutes);
});

const setPoker = (on: boolean) =>
	setFlag("poker", on, new mongoose.Types.ObjectId());

setupTestDb("routes_poker");
beforeEach(async () => {
	await clearCollections();
	clearCache();
	await setPoker(true);
});

const TABLE = "?table=scrap";
const HASH = "a".repeat(64);
const chair = (place: number, coins = 100) => ({
	coins,
	place,
	table: "scrap",
});

const json = async <T>(path: string, user?: string) =>
	(await (await get(path, user)).json()) as T;

describe("the flag", () => {
	test("while it is off every route answers 404, but a player can leave", async () => {
		const [a] = await seatPlayers(100, 100);
		await setPoker(false);
		const user = a?.id ?? "";
		const reads = ["", "/cards", "/history", "/mine"];
		const checks = [`/verify?hash=${HASH}`, `/verify/mine?hash=${HASH}`];
		for (const path of [...reads, ...checks]) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential reads
			expect((await get(path, user)).status).toBe(404);
		}
		const writes = {
			"/moves": { move: "fold", round: 1, step: 0, table: "scrap" },
			"/sit": chair(3),
			"/sit-out": { out: true, table: "scrap" },
			"/top-up": { coins: 10, table: "scrap" },
		};
		for (const [path, body] of Object.entries(writes)) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential writes
			expect((await post(path, user, body)).status).toBe(404);
		}
		expect((await post("/leave", user, { table: "scrap" })).status).toBe(200);
		expect(a && (await coinsOf(a))).toBe(200);
	});

	test("while it is off a moderator and a visitor get the 404 too", async () => {
		await setPoker(false);
		const mod = await makeUser({ luckycoins: 200 });
		await giveRole(mod, "mod");
		const reads = ["", "/cards", "/history", "/mine", `/verify?hash=${HASH}`];
		for (const path of reads) {
			for (const viewer of [mod.id, undefined]) {
				// biome-ignore lint/performance/noAwaitInLoops: sequential reads
				expect((await get(path, viewer)).status).toBe(404);
			}
		}
		expect((await post("/sit", mod.id, chair(0))).status).toBe(404);
		expect(await coinsOf(mod)).toBe(200);
	});

	test("while it is off two admins play a hand", async () => {
		await setPoker(false);
		const [a, b] = [
			await makeUser({ luckycoins: 200 }),
			await makeUser({ luckycoins: 200 }),
		];
		for (const [place, admin] of [a, b].entries()) {
			// biome-ignore lint/performance/noAwaitInLoops: one chair after the other
			await giveRole(admin, "admin");
			expect((await post("/sit", admin.id, chair(place))).status).toBe(200);
		}
		await timeUp();
		const { round } = await json<PokerView>(TABLE, a.id);
		expect(round.playing).toBe(true);
		const own = await json<PokerCards>(`/cards${TABLE}`, a.id);
		expect(own.cards).toHaveLength(2);
		const fold = await moveInput("fold");
		expect((await post("/moves", a.id, fold)).status).toBe(200);
		expect([await stackOf(a), await stackOf(b)]).toEqual([99, 101]);
		const checks = [`/verify?hash=${round.hash}`, "/history", "/mine"];
		for (const path of checks) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential reads
			const res = await get(path, a.id);
			expect(res.status).toBe(200);
			expect(res.headers.get("cache-control")).toBe("private, no-store");
		}
	});
});

describe("requests", () => {
	test("the same chair twice, and twice at once, takes the coins once", async () => {
		const user = await makeUser({ luckycoins: 200 });
		const key = crypto.randomUUID();
		await Promise.all(
			[1, 2, 3].map(() => post("/sit", user.id, chair(0), key))
		);
		const again = await post("/sit", user.id, chair(0), key);
		expect(again.status).toBe(200);
		expect(await coinsOf(user)).toBe(100);
		const more = { coins: 20, table: "scrap" };
		const topUpKey = crypto.randomUUID();
		await post("/top-up", user.id, more, topUpKey);
		await post("/top-up", user.id, more, topUpKey);
		expect(await stackOf(user)).toBe(120);
	});

	test("the same raise twice makes one move; a late one is refused", async () => {
		const [a] = await headsUp();
		const move = await moveInput("raise", 20);
		const key = crypto.randomUUID();
		expect((await post("/moves", a.id, move, key)).status).toBe(200);
		expect((await post("/moves", a.id, move, key)).status).toBe(200);
		expect(await stackOf(a)).toBe(80);
		const late = await post("/moves", a.id, move, crypto.randomUUID());
		expect(late.status).toBe(409);
		expect(await errorCode(late)).toBe("TURN_OVER");
	});

	test("a broken amount and a chair that is not there are refused", async () => {
		const user = await makeUser({ luckycoins: 200 });
		for (const body of [chair(6), chair(-1), chair(0, 50.5), chair(0, -50)]) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential writes
			expect((await post("/sit", user.id, body)).status).toBe(400);
		}
		const small = await post("/sit", user.id, chair(0, 10));
		expect(await errorCode(small)).toBe("BUY_IN");
		expect(await coinsOf(user)).toBe(200);
	});

	test("own cards and own hands need a sign-in", async () => {
		for (const path of ["/cards", "/mine", `/verify/mine?hash=${HASH}`]) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential reads
			expect((await get(path)).status).toBe(401);
		}
	});
});

describe("secrecy", () => {
	const DECK = { board: "2h 7d 9s Jh 3s", seats: ["Kc Kd", "Ac Ad"] };
	const ALL = [DECK.board, ...DECK.seats].join(" ").split(" ");
	const ACES = ["Ac", "Ad"];
	const KINGS = ["Kc", "Kd"];

	/** In quotes: the two letters alone can also be a part of a hash. */
	function expectWithout(raw: string, cards: readonly string[]) {
		for (const card of cards) {
			expect(raw).not.toContain(JSON.stringify(card));
		}
	}

	const cardsOf = async (user: TestUser) =>
		(await json<PokerCards>(`/cards${TABLE}`, user.id)).cards;

	const text = async (path: string, viewer?: string) =>
		await (await get(path, viewer)).text();

	/** What a read can show to these viewers, and to nobody signed in. */
	async function publicAnswers(users: readonly TestUser[], hash: string) {
		const paths = [TABLE, "/history", `/verify?hash=${hash}`];
		const viewers = [...users.map(({ id }) => id), undefined];
		return await Promise.all(
			paths.flatMap((path) => viewers.map((viewer) => text(path, viewer)))
		);
	}

	const secrets = async (number: number) => {
		const row = await CasinoTableRoundModel.findOne({ number })
			.select("+serverSeed +result")
			.lean();
		return {
			deck: String(row?.result).slice(0, 12),
			seed: String(row?.serverSeed),
		};
	};

	test("while the hand runs, each player gets their own cards alone", async () => {
		const [a, b] = await headsUp(DECK);
		const stranger = await makeUser();
		const { round } = await json<PokerView>(TABLE);
		const { deck, seed } = await secrets(round.number);
		expect(seed).toHaveLength(32);
		for (const raw of await publicAnswers([a, b, stranger], round.hash)) {
			expectWithout(raw, ALL);
			expect(raw).not.toContain(seed);
			expect(raw).not.toContain(deck);
			expect(raw).not.toContain('"hole"');
		}
		const own = await get(`/cards${TABLE}`, a.id);
		expect(own.headers.get("cache-control")).toContain("no-store");
		expect((await own.json()) as PokerCards).toEqual({
			cards: ACES,
			round: round.number,
		});
		expect(await cardsOf(b)).toEqual(KINGS);
		expect(await cardsOf(stranger)).toEqual([]);
		expectWithout(await text("/mine", b.id), ALL);
		// The answer of a move is the table everybody sees.
		const moved = await post("/moves", a.id, await moveInput("call"));
		expect(moved.status).toBe(200);
		expectWithout(await moved.text(), ALL);
		// A read of the rows that does not ask for the deck does not get it.
		const row = JSON.stringify(
			await CasinoTableRoundModel.findOne(OPEN).lean()
		);
		expect(row).not.toContain(deck);
		expect(row).not.toContain(seed);
	});

	test("after a fold the cards stay hidden, also in the fairness check", async () => {
		const [a, b] = await headsUp(DECK);
		const { round } = await json<PokerView>(TABLE);
		await post("/moves", a.id, await moveInput("fold"));
		const { deck, seed } = await secrets(round.number);
		for (const raw of await publicAnswers([a, b], round.hash)) {
			expectWithout(raw, ALL);
			expect(raw).not.toContain(seed);
			expect(raw).not.toContain(deck);
		}
		const mine = await text("/mine", a.id);
		expect(mine).toContain('"Ac"');
		expectWithout(mine, KINGS);
		expectWithout(await text("/mine", b.id), ACES);
		expectWithout(await text(`/verify/mine?hash=${round.hash}`, b.id), ACES);
	});

	test("a shown hand is open, and every lock checks out", async () => {
		const [a, b] = await headsUp();
		const { round } = await json<PokerView>(TABLE);
		const check = `/verify?hash=${round.hash}`;
		expect((await get(check)).status).toBe(404);
		const cards = await cardsOf(a);
		await post("/moves", a.id, await moveInput("raise", 100));
		await post("/moves", b.id, await moveInput("call"));
		const { last } = await json<PokerView>(TABLE);
		expect(last?.seats[0]?.hand?.cards).toEqual(cards);
		const proof = await json<PokerVerification>(check);
		expect(proof.matches).toBe(true);
		expect(proof.shown).toHaveLength(2);
		const own = await get(`/verify/mine?hash=${round.hash}`, a.id);
		expect(own.headers.get("cache-control")).toContain("no-store");
		const { cards: opened } = (await own.json()) as PokerOwnVerification;
		expect(opened.map(({ card }) => card)).toEqual(cards);
	});

	test("the cards of the next hand are not known either", async () => {
		const users = await seatPlayers(100, 100);
		await fixDeck(DECK);
		const { round } = await json<PokerView>(TABLE);
		expect(round.playing).toBe(false);
		for (const raw of await publicAnswers(users, round.hash)) {
			expectWithout(raw, ALL);
		}
		expect(await Promise.all(users.map(cardsOf))).toEqual([[], []]);
	});
});

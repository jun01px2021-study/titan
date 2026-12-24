// Bingo over HTTP (#220): hidden while its flag is off, a repeated request
// takes the coins once, and the numbers and the seed of an open draw are in no
// answer.
import { beforeEach, describe, expect, test } from "bun:test";

import type { BingoVerification, BingoView } from "@hype/contracts/bingo";
import { CasinoTableRoundModel, mongoose } from "@hype/db";

import { buildTestClient, errorCode } from "../services/casino/test-app";
import {
	clearCollections,
	makeUser,
	profileOf,
	setupTestDb,
	testDbUrl,
} from "../services/casino/test-helpers";

process.env.DATABASE_URL = testDbUrl("routes_bingo");
process.env.JOBS_ENABLED = "false";
const { casinoBingoRoutes } = await import("./casino-bingo");
const { ensureBingoRound } = await import("../services/casino/bingo");
const { runDueBingo } = await import("../services/casino/bingo-draw");
const { setFlag } = await import("../services/core/flags");
const { get, post } = await buildTestClient("/api/casino/bingo", (app) => {
	app.route("/api/casino/bingo", casinoBingoRoutes);
});

const setBingo = (on: boolean) =>
	setFlag("bingo", on, new mongoose.Types.ObjectId());

setupTestDb("routes_bingo");
beforeEach(async () => {
	await clearCollections();
	await setBingo(true);
});

const view = async (user?: string) =>
	(await (await get("", user)).json()) as BingoView;

describe("the flag", () => {
	test("while it is off every route answers 404", async () => {
		await setBingo(false);
		const user = await makeUser({ luckycoins: 100 });
		for (const path of ["", "/history", "/mine"]) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential reads
			expect((await get(path, user.id)).status).toBe(404);
		}
		const order = { cards: 2, round: 1 };
		expect((await post("/cards", user.id, order)).status).toBe(404);
		expect((await profileOf(user.id))?.luckycoins).toBe(100);
	});
});

describe("cards", () => {
	test("the same request twice, also at once, takes the coins once", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const { round } = await view();
		const order = { cards: 2, round: round.number };
		const key = crypto.randomUUID();
		await Promise.all([1, 2, 3].map(() => post("/cards", user.id, order, key)));
		const again = await post("/cards", user.id, order, key);
		expect(again.status).toBe(200);
		expect((await profileOf(user.id))?.luckycoins).toBe(95);
		expect((await view(user.id)).mine?.cards).toHaveLength(2);
	});

	test("a broken number of cards is refused, and so is a sixth card", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const { number } = (await view()).round;
		const send = (cards: number) =>
			post("/cards", user.id, { cards, round: number });
		expect((await send(0)).status).toBe(400);
		expect((await send(1.5)).status).toBe(400);
		expect((await send(6)).status).toBe(400);
		expect((await send(5)).status).toBe(200);
		expect(await errorCode(await send(1))).toBe("CARD_LIMIT");
		expect((await profileOf(user.id))?.luckycoins).toBe(80);
	});

	test("own draws need a sign-in", async () => {
		expect((await get("/mine")).status).toBe(401);
	});
});

describe("secrecy", () => {
	test("the order and the seed stay hidden until the draw is over", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const { round } = await view();
		await post("/cards", user.id, { cards: 1, round: round.number });
		const stored = await CasinoTableRoundModel.findOne({
			game: "bingo",
			number: round.number,
		})
			.select("+serverSeed +result")
			.lean();
		const seed = String(stored?.serverSeed);
		expect(seed).toHaveLength(32);
		for (const path of ["", "/history", "/mine"]) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential reads
			const raw = await (await get(path, user.id)).text();
			expect(raw).not.toContain(seed);
			expect(raw).not.toContain(String(stored?.result));
			expect(raw).not.toContain("closesAt");
		}
		const check = `/verify?hash=${round.hash}`;
		expect((await get(check)).status).toBe(404);

		// The last call, the start and the end, each at its time.
		for (let i = 0; i < 3; i += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: one step after the other
			const { closesAt } = await ensureBingoRound();
			await runDueBingo(closesAt);
		}
		const proof = (await (await get(check)).json()) as BingoVerification;
		expect(proof.serverSeed).toBe(seed);
		expect(proof.matches).toBe(true);
		expect(proof.order.join(",")).toBe(String(stored?.result));
	});
});

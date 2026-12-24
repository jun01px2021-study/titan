// Crash over HTTP (#155): hidden while its flag is off, but for the cash-out of
// a running round; a repeated request counts once; and nothing about the end of
// an open round is in any answer.
import { beforeEach, describe, expect, test } from "bun:test";

import type { CrashVerification, CrashView } from "@hype/contracts/crash";
import { CRASH_TOP } from "@hype/contracts/crash-rules";
import { CasinoTableRoundModel, mongoose } from "@hype/db";

import { buildTestClient, errorCode } from "../services/casino/test-app";
import {
	clearCollections,
	makeUser,
	profileOf,
	setupTestDb,
	testDbUrl,
} from "../services/casino/test-helpers";

process.env.DATABASE_URL = testDbUrl("routes_crash");
process.env.JOBS_ENABLED = "false";
const { casinoCrashRoutes } = await import("./casino-crash");
const { settleDueRounds } = await import("../services/casino/crash");
const { flownFor, later } = await import("../services/casino/crash-test-table");
const { setFlag } = await import("../services/core/flags");
const { get, post } = await buildTestClient("/api/casino/crash", (app) => {
	app.route("/api/casino/crash", casinoCrashRoutes);
});

const setCrash = (on: boolean) =>
	setFlag("crash", on, new mongoose.Types.ObjectId());

setupTestDb("routes_crash");
beforeEach(async () => {
	await clearCollections();
	await setCrash(true);
});

const table = async (user?: string) =>
	(await (await get("?table=scrap", user)).json()) as CrashView;

const bet = (round: number, coins: unknown = 10, auto: unknown = null) => ({
	auto,
	coins,
	round,
	table: "scrap",
});
const out = (round: number) => ({ round, table: "scrap" });

const coinsOf = async (id: string) => (await profileOf(id))?.luckycoins ?? 0;

describe("the flag", () => {
	test("while it is off every route answers 404", async () => {
		await setCrash(false);
		const user = await makeUser({ luckycoins: 100 });
		for (const path of ["", "/history", "/mine"]) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential reads
			expect((await get(path, user.id)).status).toBe(404);
		}
		expect((await post("/bets", user.id, bet(1))).status).toBe(404);
		expect(await coinsOf(user.id)).toBe(100);
	});

	test("turned off in a running round, a player still gets out", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const { number } = (await table()).round;
		await post("/bets", user.id, bet(number));
		await flownFor(5000, CRASH_TOP);
		await setCrash(false);
		expect((await post("/cash-out", user.id, out(number))).status).toBe(200);
		expect(await coinsOf(user.id)).toBeGreaterThan(100);
	});
});

describe("bets", () => {
	test("the same request twice, also at once, takes the coins once", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const { number } = (await table()).round;
		const key = crypto.randomUUID();
		await Promise.all(
			[1, 2, 3].map(() => post("/bets", user.id, bet(number), key))
		);
		const again = await post("/bets", user.id, bet(number), key);
		expect(again.status).toBe(200);
		expect(await coinsOf(user.id)).toBe(90);
	});

	test("a broken amount, a wrong target and a bet over the limit are refused", async () => {
		const user = await makeUser({ luckycoins: 1000 });
		const { number } = (await table()).round;
		const send = (coins: unknown, auto: unknown = null) =>
			post("/bets", user.id, bet(number, coins, auto));
		expect((await send(1.5)).status).toBe(400);
		expect((await send(-5)).status).toBe(400);
		expect((await send(10, 100)).status).toBe(400);
		expect((await send(10, CRASH_TOP + 1)).status).toBe(400);
		expect((await send(10, 150.5)).status).toBe(400);
		expect(await errorCode(await send(51))).toBe("BET_LIMIT");
		expect(await coinsOf(user.id)).toBe(1000);
	});

	test("own rounds need a sign-in", async () => {
		expect((await get("/mine")).status).toBe(401);
	});
});

describe("the cash-out", () => {
	test("the same request twice, or a new one from another tab, pays once", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const { number } = (await table()).round;
		await post("/bets", user.id, bet(number));
		await flownFor(5000, CRASH_TOP);
		const key = crypto.randomUUID();
		const first = await post("/cash-out", user.id, out(number), key);
		expect(first.status).toBe(200);
		const { mine } = (await first.json()) as CrashView;
		expect(mine?.payout).toBeGreaterThan(10);
		await post("/cash-out", user.id, out(number), key);
		await Promise.all([
			post("/cash-out", user.id, out(number)),
			post("/cash-out", user.id, out(number)),
		]);
		expect(await coinsOf(user.id)).toBe(90 + Number(mine?.payout));
	});

	test("the page cannot name a multiplier or a time", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const { number } = (await table()).round;
		await post("/bets", user.id, bet(number));
		await flownFor(5000, CRASH_TOP);
		const send = (more: object) =>
			post("/cash-out", user.id, { ...out(number), ...more });
		expect((await send({ multiplier: 5000 })).status).toBe(400);
		expect((await send({ at: "2020-01-01T00:00:00Z" })).status).toBe(400);
		expect(await coinsOf(user.id)).toBe(90);
	});

	test("before the takeoff it is refused", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const { number } = (await table()).round;
		await post("/bets", user.id, bet(number));
		const early = await post("/cash-out", user.id, out(number));
		expect(early.status).toBe(409);
		expect(await errorCode(early)).toBe("NOT_STARTED");
	});
});

describe("secrecy", () => {
	test("the end of an open round is in no answer, and checks out after it", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const { hash, number } = (await table()).round;
		await post("/bets", user.id, bet(number, 10, 200));
		const stored = await CasinoTableRoundModel.findOne({
			game: "crash",
			number,
		})
			.select("+serverSeed +result")
			.lean();
		const seed = String(stored?.serverSeed);
		const end = stored?.closesAt?.toISOString() ?? "";
		expect(seed).toHaveLength(32);
		expect(end).not.toBe("");
		for (const path of ["?table=scrap", "/history", "/mine"]) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential reads
			const raw = await (await get(path, user.id)).text();
			expect(raw).not.toContain(seed);
			expect(raw).not.toContain(end);
			for (const name of ["clock", "closesAt", "result", "serverSeed"]) {
				expect(raw).not.toContain(`"${name}"`);
			}
		}
		const view = await table(user.id);
		expect(view.mine?.crash).toBeNull();
		expect(view.last).toEqual([]);
		const check = `/verify?hash=${hash}`;
		expect((await get(check)).status).toBe(404);

		await settleDueRounds(later());
		const proof = (await (await get(check)).json()) as CrashVerification;
		expect(proof.serverSeed).toBe(seed);
		expect(proof.matches).toBe(true);
		expect(String(proof.crash)).toBe(String(stored?.result));
	});
});

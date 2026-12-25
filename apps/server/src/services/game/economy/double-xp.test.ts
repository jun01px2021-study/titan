// The Double XP cheat code (#264) through the reward kernel: every XP reason
// counts twice, on top of the other boosts, for exactly as long as the code
// runs, never more than twice, and a replayed event pays once.
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	CheatCodeModel,
	DailyTitleModel,
	mongoose,
	ProfileModel,
	SeasonPlayerModel,
} from "@hype/db";
import {
	DOUBLE_XP_CHEAT_KEY,
	DOUBLE_XP_FUNCTION,
	type EventResult,
	type StoreUseResult,
} from "@hype/game-contract";

import type { App } from "../../../app";
import { clearTitleHolders } from "../../titles/holders";
import { weekPeriod, weekStartKey } from "../../titles/periods";
import type { EventCtx } from "../core/registry";
import type { XpBoostInput } from "../core/rewards";
import { runSiteAction } from "../core/site-ctx";
import {
	A,
	B,
	give,
	join,
	only,
	owned,
	resetStore,
	STORE_MODELS,
	seedItems,
} from "../store/test-kit";
import { setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { clearBoostCache } from "./boosts";
import { activeDoubleXp, doubleXpBoost } from "./double-xp";

/** 20 XP: whole under every other boost and too little to level anybody up. */
const BASE_MILLI = 20_000;
const HOUR_MS = 3_600_000;
const CODE = 7101;

let app: App;

setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests([...STORE_MODELS, "DailyTitle"], {
		rewardPlugins: true,
	});
}, 120_000);

beforeEach(async () => {
	await resetStore();
	clearBoostCache();
	clearTitleHolders();
});

const profileOf = async (steamId: string) => {
	const profile = await ProfileModel.findOne({ steamId }).lean();
	if (!profile) {
		throw new Error(`no profile for ${steamId}`);
	}
	return profile;
};
const scoreOf = async (steamId: string) =>
	(await profileOf(steamId)).score ?? 0;

/** A server both players are on. */
async function joined(): Promise<SimServer> {
	const sim = await createSimServer(app);
	sim.connect(A);
	sim.connect(B);
	await sim.flush();
	return sim;
}

/** `steamId` used a code: it runs from `from` to `to`. */
async function running(
	steamId: string,
	from = new Date(Date.now() - 60_000),
	to = new Date(Date.now() + HOUR_MS)
) {
	const { userId } = await profileOf(steamId);
	await CheatCodeModel.create({
		eventId: `test:${steamId}:${from.getTime()}`,
		expiresAt: to,
		key: DOUBLE_XP_CHEAT_KEY,
		kind: "personal",
		seconds: Math.round((to.getTime() - from.getTime()) / 1000),
		startedAt: from,
		steamId,
		userId,
	});
	return userId;
}

const input = (
	userId: unknown,
	reason = "kill",
	occurredAt = new Date()
): XpBoostInput => ({
	baseMilliXp: 1000,
	ctx: { occurredAt } as EventCtx,
	reason,
	userId: userId as XpBoostInput["userId"],
});

/** The same kill XP for both players, in one batch on one server. */
async function earn(sim: SimServer) {
	const before = [await scoreOf(A), await scoreOf(B)] as const;
	for (const id of [A, B]) {
		sim.counter(id, "xp:kill", BASE_MILLI);
		sim.flushCounters(id);
	}
	await sim.flush();
	return {
		a: (await scoreOf(A)) - before[0],
		b: (await scoreOf(B)) - before[1],
	};
}

/** A reward claimed on the website, as contracts and challenges pay it. */
const claim = async (steamId: string, reason: string) => {
	const { userId } = await profileOf(steamId);
	const summary = await runSiteAction(
		{
			ledgerRef: { id: new mongoose.Types.ObjectId(), type: "Test" },
			type: "site.test",
			userId,
		},
		(ctx) =>
			ctx.rewards.grant(
				userId,
				[{ baseMilliXp: BASE_MILLI, kind: "xp", reason }],
				{ reason: "test" }
			)
	);
	return summary.xp;
};

describe("the provider", () => {
	test("2 while the code runs: from its start up to, not including, its end", async () => {
		await joined();
		const from = new Date(Date.now() - HOUR_MS);
		const to = new Date(Date.now() - HOUR_MS / 2);
		const userId = await running(A, from, to);
		const at = (ms: number) =>
			doubleXpBoost(input(userId, "kill", new Date(ms)));
		expect(await at(from.getTime() - 1)).toBe(1);
		expect(await at(from.getTime())).toBe(2);
		expect(await at(to.getTime() - 1)).toBe(2);
		expect(await at(to.getTime())).toBe(1);
		expect(await activeDoubleXp(userId)).toBeNull();
	});

	test("every reason counts, an EXP pack's fixed XP does not", async () => {
		await joined();
		const userId = await running(A);
		for (const reason of [
			"assist",
			"autoSeed",
			"challenge",
			"contract",
			"loot:faucet",
			"loot:xpVial",
			"quest",
			"timePlayed",
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: a handful of reads
			expect(await doubleXpBoost(input(userId, reason)), reason).toBe(2);
		}
		expect(await doubleXpBoost(input(userId, "expPack"))).toBe(1);
	});

	test("another player's code and another cheat code change nothing", async () => {
		await joined();
		await running(A);
		const { userId } = await profileOf(B);
		await CheatCodeModel.create({
			eventId: "test:helium",
			expiresAt: new Date(Date.now() + HOUR_MS),
			key: "helium",
			kind: "personal",
			seconds: 900,
			startedAt: new Date(Date.now() - 60_000),
			steamId: B,
			userId,
		});
		expect(await doubleXpBoost(input(userId))).toBe(1);
	});
});

describe("XP awards", () => {
	test("play XP counts twice, after every other boost; season XP too", async () => {
		const sim = await joined();
		const plain = await earn(sim);
		expect(plain.b).toBeGreaterThan(0);
		expect(plain.a).toBe(plain.b);

		await running(A);
		const doubled = await earn(sim);
		expect(doubled.b).toBe(plain.b);
		expect(Math.abs(doubled.a - 2 * doubled.b)).toBeLessThanOrEqual(1);
		const seasonOf = async (steamId: string) =>
			(
				await SeasonPlayerModel.findOne({
					userId: (await profileOf(steamId)).userId,
				}).lean()
			)?.xp ?? 0;
		expect(await seasonOf(A)).toBe(await scoreOf(A));
	});

	test("it doubles a region owner's bonus with the rest", async () => {
		const sim = await joined();
		const userId = await running(A);
		const now = new Date();
		const week = weekPeriod(weekStartKey(now));
		await DailyTitleModel.create({
			awardedAt: now,
			boostPct: 15,
			day: week.key,
			endsAt: week.end,
			period: "week",
			startsAt: week.start,
			steamId: A,
			titleId: "region-owner:sea",
			userId,
			value: 50_000,
		});
		clearTitleHolders();
		const { a, b } = await earn(sim);
		expect(Math.abs(a - b * 1.15 * 2)).toBeLessThanOrEqual(2);
	});

	test("contract, quest and challenge rewards claimed on the website count twice", async () => {
		await joined();
		await running(A);
		for (const reason of ["contract", "quest", "challenge"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one claim after the other
			const [a, b] = [await claim(A, reason), await claim(B, reason)];
			expect(b, reason).toBeGreaterThan(0);
			expect(Math.abs(a - 2 * b), reason).toBeLessThanOrEqual(1);
		}
	});

	test("a replayed event is paid once", async () => {
		const sim = await joined();
		await running(A);
		sim.counter(A, "xp:kill", BASE_MILLI);
		sim.flushCounters(A);
		const row = sim.outbox.at(-1);
		await sim.flush();
		const score = await scoreOf(A);
		expect(score).toBeGreaterThan(0);
		const replay = await sim.postBatch(sim.batchBody([row as never]));
		expect(replay.body?.results[0]?.status).toBe("duplicate");
		expect(await scoreOf(A)).toBe(score);
	});
});

describe("using the code in game", () => {
	const cheatOf = (r: EventResult) =>
		(r.result as StoreUseResult | undefined)?.cheat;

	test("a second one adds time and never more XP; the third is refused and kept", async () => {
		const ids = await seedItems([
			{ function: DOUBLE_XP_FUNCTION, legacyId: CODE },
		]);
		const sim = await createSimServer(app);
		await join(sim, A, 0, sim.now() - 60);
		const codes = await give(A, ids.get(CODE), 3);
		const t0 = sim.now() - 13;
		const rows = codes.map((inventoryId, i) =>
			sim.emit(
				"store.use",
				A,
				{ inventoryId },
				{ immediate: true, occurredAt: t0 + i * 6 }
			)
		);
		const { results } = await sim.flush();
		const out = rows.map((row) => only(results, sim, row.seq));
		expect(out.map((o) => o.status)).toEqual([
			"applied",
			"applied",
			"rejected",
		]);
		expect(out[2]?.code).toBe("CHEAT_CAPPED");
		expect(await owned(A, ids.get(CODE))).toBe(1);

		const [first, second] = out.map(cheatOf);
		expect(first).toMatchObject({ extended: false, key: DOUBLE_XP_CHEAT_KEY });
		expect(second?.extended).toBe(true);
		expect((second?.expiresAt ?? 0) - (first?.expiresAt ?? 0)).toBe(1800);
		const { userId } = await profileOf(A);
		expect(
			await doubleXpBoost(input(userId, "kill", new Date(Date.now() + 1000)))
		).toBe(2);

		// The same use delivered again adds no time.
		const again = await sim.postBatch(sim.batchBody([rows[1] as never]));
		expect(again.body?.results[0]?.status).toBe("duplicate");
		const docs = await CheatCodeModel.find({ userId }).lean();
		expect(docs.map((d) => d.seconds)).toEqual([3600]);

		// The game shows it: the player section carries the end.
		const snap = await sim.snapshot(A, { sections: ["cheats"] });
		const sections = (snap.body?.sections ?? {}) as Record<string, unknown>;
		expect(sections.cheats).toEqual({
			items: [{ expiresAt: second?.expiresAt, key: DOUBLE_XP_CHEAT_KEY }],
		});
	});
});

// Players who were AFK in an MvM run (#1985): their wave or run does not count
// for them, and the rest of the team keeps everything.
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { NovusMissionCompletionModel, NovusWaveModel } from "@hype/db";

import type { App } from "../../../app";
import {
	A,
	B,
	complete,
	known,
	mvmServer,
	RUN,
	run,
	WAVES,
	xpOf,
} from "../testing/mvm";
import { clearGameDb, setupGameTests } from "../testing/setup";
import type { SimServer } from "../testing/sim";

let app: App;

setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests([
		"NovusMap",
		"NovusMission",
		"NovusMissionCompletion",
		"NovusSession",
		"NovusStarReward",
		"NovusStarTimes",
		"NovusWave",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

const KEY = "session-one";
/** Seconds away of the 100 a wave takes. */
type Away = Record<string, number>;

const wave = (sim: SimServer, n: number, away: Away) =>
	run(sim, "mvm.wave", {
		...RUN,
		durationSec: 100,
		players: [A, B].map((steamId) => ({
			afkSec: away[steamId] ?? 0,
			aliveSec: 100,
			class: 1,
			steamId,
		})),
		sessionKey: KEY,
		success: true,
		wave: n,
	});

/** A and B win every wave, away for these seconds of each, and finish. */
async function finish(sim: SimServer, waves: readonly Away[]) {
	for (const [i, away] of waves.entries()) {
		// biome-ignore lint/performance/noAwaitInLoops: one wave after the other.
		await wave(sim, i + 1, away);
	}
	return await run(sim, "mvm.mission.complete", complete(KEY));
}

const every = (away: Away) => Array.from({ length: WAVES }, () => away);

const rowOf = (steamId: string) =>
	NovusMissionCompletionModel.findOne({ steamId }).lean();

describe("a wave", () => {
	test("does not count for the player who was away for most of it", async () => {
		const sim = await mvmServer(app);
		expect(await wave(sim, 1, { [B]: 51 })).toMatchObject({
			afk: [{ afkSec: 51, aliveSec: 100, steamId: B }],
			record: true,
		});
		const ofA = await NovusWaveModel.findOne({ steamId: A }).lean();
		expect(ofA).toMatchObject({ afkSec: 0, aliveSec: 100, unranked: "" });
		expect(ofA).not.toHaveProperty("afk");
		expect(await NovusWaveModel.findOne({ steamId: B }).lean()).toMatchObject({
			afk: true,
			afkSec: 51,
			unranked: "",
		});
	});

	test("counts for a player who was away for half of it", async () => {
		const sim = await mvmServer(app);
		expect(await wave(sim, 1, { [B]: 50 })).toMatchObject({ afk: [] });
	});

	test("everyone was away in has no rank", async () => {
		const sim = await mvmServer(app);
		expect(await wave(sim, 1, { [A]: 90, [B]: 90 })).toMatchObject({
			record: false,
		});
		expect(await NovusWaveModel.countDocuments({ unranked: "afk" })).toBe(2);
	});

	test("of a plugin that does not count it says nothing", async () => {
		const sim = await mvmServer(app);
		expect(
			await run(sim, "mvm.wave", {
				...RUN,
				durationSec: 100,
				players: [{ class: 1, steamId: A }],
				sessionKey: KEY,
				success: true,
				wave: 1,
			})
		).toMatchObject({ afk: [], record: true });
		const row = await NovusWaveModel.findOne({}).lean();
		expect(row).not.toHaveProperty("afkSec");
		expect(row).not.toHaveProperty("aliveSec");
	});
});

describe("a run", () => {
	test("pays the team, not the player who was away for most of it", async () => {
		const sim = await mvmServer(app);
		await known();
		const before = await xpOf(B);
		const result = await finish(sim, every({ [B]: 80 }));
		expect(result).toMatchObject({
			afk: [{ afkSec: 320, aliveSec: 400, steamId: B }],
			record: true,
		});
		expect(result.bonus.map((row) => row.steamId)).toEqual([A]);
		expect(await xpOf(B)).toBe(before);
		expect(await rowOf(A)).toMatchObject({
			afkSec: 0,
			afkWaves: 0,
			unranked: "",
			wavesPlayed: WAVES,
		});
		expect(await rowOf(B)).toMatchObject({
			afk: true,
			afkSec: 320,
			afkWaves: WAVES,
			aliveSec: 400,
			bonusXp: 0,
			rewards: [],
			unranked: "",
			wavesPlayed: 0,
		});
	});

	test("pays a player who was away for one wave of it", async () => {
		const sim = await mvmServer(app);
		await known();
		const result = await finish(sim, [{ [B]: 90 }, {}, {}, {}]);
		expect(result).toMatchObject({ afk: [] });
		expect(result.bonus.map((row) => row.steamId).sort()).toEqual(
			[A, B].sort()
		);
		const ofB = await rowOf(B);
		expect(ofB).toMatchObject({
			afkSec: 90,
			afkWaves: 1,
			wavesPlayed: WAVES - 1,
		});
		expect(ofB).not.toHaveProperty("afk");
	});

	test("everyone was away in has no rank and pays nothing", async () => {
		const sim = await mvmServer(app);
		await known();
		expect(await finish(sim, every({ [A]: 90, [B]: 90 }))).toMatchObject({
			bonus: [],
			record: false,
		});
		expect(await rowOf(A)).toMatchObject({ unranked: "afk" });
	});
});

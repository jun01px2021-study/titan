// bun test apps/server/src/services/stats/mission-invalid.test.ts
// Runs that do not count on the MvM boards (#1831), and times in milliseconds
// next to the older ones in whole seconds (#1832).
import { describe, expect, test } from "bun:test";
import {
	NovusMissionCompletionModel,
	NovusWaveModel,
	SeasonModel,
} from "@hype/db";

import { profiledReads, readsOn } from "../../testing/plan-checks";
import { clearCache } from "./cache";
import { missionTimesBoard } from "./mission-times";
import { playerMissionTimes } from "./player-missions";
import { ago, ObjectId, setupStatsDatabase } from "./stats.fixtures";

setupStatsDatabase();

const MISSION = "mvm_coaltown_advanced";
const DAY = 86_400_000;
const sid = (n: number) => String(76_561_198_600_000_000n + BigInt(n));
const GOD = { invalid: "god", invalidWave: 3, unranked: "admin" };

interface Saved {
	at?: Date;
	extra?: Record<string, unknown>;
	players?: number[];
	sessionId?: InstanceType<typeof ObjectId>;
}

const rowsOf = ({
	extra = {},
	players = [1, 2],
	sessionId = new ObjectId(),
}: Saved) =>
	players.map((n) => ({
		map: "mvm_coaltown",
		popfile: MISSION,
		sessionId,
		steamId: sid(n),
		teamSize: players.length,
		unranked: "",
		x1000: false,
		...extra,
	}));

const saveRun = (time: number, saved: Saved = {}) => {
	const completedAt = saved.at ?? ago(DAY);
	return NovusMissionCompletionModel.collection.insertMany(
		rowsOf(saved).map((row) => ({ completedAt, time, ...row }))
	);
};

const saveWave = (wave: number, time: number, saved: Saved = {}) =>
	NovusWaveModel.collection.insertMany(
		rowsOf(saved).map((row) => ({
			playedAt: saved.at ?? ago(DAY),
			success: true,
			time,
			wave,
			...row,
		}))
	);

const board = (
	wanted: Omit<Parameters<typeof missionTimesBoard>[0], "mission"> = {}
) =>
	missionTimesBoard({ mission: MISSION, ...wanted }, () => Promise.resolve());

describe("invalid runs", () => {
	test("show only when asked for, with their reason, no place and no stars", async () => {
		const sessionId = new ObjectId();
		const extra = { ...GOD, stars: 4 }; // a run from before the reasons has them
		await saveRun(300);
		await saveRun(100, { extra, sessionId });
		await saveWave(1, 10, { extra, sessionId });
		const normal = await board();
		expect(normal).not.toHaveProperty("invalid");
		expect(normal.items.map((r) => r.seconds)).toEqual([300]);
		const all = await board({ invalid: true });
		expect(all.items).toEqual(normal.items);
		expect(all.waves).toEqual([]);
		expect(all.mission).toMatchObject({ bestSeconds: 300, runs: 1 });
		expect(all.invalid).toMatchObject([
			{
				id: String(sessionId),
				invalid: { reason: "god", wave: 3 },
				players: [{ steamId: sid(1) }, { steamId: sid(2) }],
				seconds: 100,
				waveTimes: [{ seconds: 10, wave: 1 }],
			},
		]);
		expect(all.invalid?.[0]).not.toHaveProperty("rank");
		expect(all.invalid?.[0]).not.toHaveProperty("stars");
		expect(all.invalid?.[0]?.waveTimes[0]).not.toHaveProperty("stars");
	});

	test("every run of a team, the newest first, of the board's choice", async () => {
		await SeasonModel.collection.insertOne({
			endsAt: ago(-DAY),
			name: "One",
			number: 1,
			startsAt: ago(DAY * 4),
		});
		await saveRun(100, { at: ago(DAY * 5), extra: GOD });
		await saveRun(120, { at: ago(DAY * 3), extra: GOD });
		await saveRun(110, { at: ago(DAY * 2), extra: GOD });
		await saveRun(90, { extra: GOD, players: [1] });
		await saveRun(80, { extra: { ...GOD, x1000: true } });
		const seconds = async (wanted: Parameters<typeof board>[0]) =>
			(await board({ invalid: true, ...wanted })).invalid?.map(
				(r) => r.seconds
			);
		expect(await seconds({ x1000: false })).toEqual([90, 110, 120, 100]);
		expect(await seconds({ season: 1, x1000: false })).toEqual([90, 110, 120]);
		expect(await seconds({ team: 1, x1000: false })).toEqual([90]);
		expect(await seconds({ x1000: true })).toEqual([80]);
	});

	test("other unranked runs are not invalid", async () => {
		await saveRun(100, { extra: { unranked: "late" } });
		expect((await board({ invalid: true })).invalid).toEqual([]);
	});

	test("the read is served by an index", async () => {
		await Promise.all([
			NovusMissionCompletionModel.createIndexes(),
			NovusWaveModel.createIndexes(),
		]);
		await saveRun(300);
		await saveRun(100, { extra: GOD });
		const ops = await profiledReads(async () => {
			await board({ invalid: true });
		});
		for (const op of readsOn(ops, "novus_mission_completions")) {
			expect(op.planSummary ?? "").toStartWith("IXSCAN");
		}
	});

	test("are on the profile, apart from the best times", async () => {
		await saveRun(300);
		await saveRun(100, { extra: GOD });
		const mine = await playerMissionTimes(sid(1));
		expect(mine.items.map((r) => r.seconds)).toEqual([300]);
		expect(mine.invalid).toMatchObject([
			{ invalid: { reason: "god", wave: 3 }, seconds: 100 },
		]);
	});
});

describe("milliseconds", () => {
	test("a run wins by a few, and says that it has them", async () => {
		const exact = { exact: true };
		await saveRun(300);
		await saveRun(299.987, { extra: exact, players: [3] });
		await saveRun(299.984, { extra: exact, players: [4] });
		await saveWave(1, 60);
		await saveWave(1, 59.996, { extra: exact, players: [3] });
		const { items, mission, waves } = await board();
		expect(items.map((r) => [r.rank, r.seconds, r.exact])).toEqual([
			[1, 299.984, true],
			[2, 299.987, true],
			[3, 300, undefined],
		]);
		expect(mission).toMatchObject({
			bestSeconds: 299.984,
			exact: ["bestSeconds"],
		});
		expect(waves).toMatchObject([{ exact: true, seconds: 59.996 }]);
	});

	test("an older best is not called exact", async () => {
		await saveRun(300);
		await saveRun(300.004, { extra: { exact: true }, players: [3] });
		clearCache();
		expect((await board()).mission).toMatchObject({
			bestSeconds: 300,
			exact: [],
		});
	});
});

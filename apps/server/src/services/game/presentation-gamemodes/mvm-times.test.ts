// MvM wave and mission times (#1443): what counts as the best ranked time, when
// a time is a record, and what a completion row says about each player's run.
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
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";

const A = "76561198000004321";
const B = "76561198000000001";

let app: App;

setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests([
		"NovusMap",
		"NovusMission",
		"NovusMissionCompletion",
		"NovusSession",
		"NovusWave",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

interface Time {
	best: number | null;
	bestMs: number | null;
	record: boolean;
}

async function server(): Promise<SimServer> {
	const sim = await createSimServer(app);
	for (const steamId of [A, B]) {
		sim.connect(steamId, `Name ${steamId.slice(-2)}`);
	}
	await sim.heartbeat();
	await sim.drain();
	return sim;
}

async function run(
	sim: SimServer,
	type: string,
	payload: Record<string, unknown>
): Promise<Time> {
	const row = sim.emit(type, null, payload);
	const res = await sim.flush();
	const r = res.results.get(sim.eventId(row.seq));
	if (r?.status !== "applied") {
		throw new Error(`${type}: ${r?.status} ${r?.code ?? ""}`);
	}
	return r.result as Time;
}

const RUN = {
	map: "mvm_ma_test",
	popfile: "mvm_ma_test_expert",
	unranked: "",
	x1000: false,
};

const wave = (
	sessionKey: string,
	durationSec: number,
	extra: Record<string, unknown> = {},
	players = [A, B]
) => ({
	...RUN,
	durationSec,
	players: players.map((steamId) => ({ class: 1, steamId })),
	sessionKey,
	success: true,
	wave: 1,
	...extra,
});

describe("mvm times", () => {
	test("the first ranked wave is a record, then only a faster one", async () => {
		const sim = await server();
		const send = (seconds: number, extra?: Record<string, unknown>) =>
			run(sim, "mvm.wave", wave("session-one", seconds, extra));
		expect(await send(100)).toMatchObject({ best: null, record: true });
		expect(await send(100)).toMatchObject({ best: 100, record: false });
		expect(await send(90)).toMatchObject({ best: 100, record: true });
		expect(await send(120)).toMatchObject({ best: 90, record: false });
	});

	test("lost, unranked and old plugins' waves are never the best time", async () => {
		const sim = await server();
		const send = (seconds: number, extra?: Record<string, unknown>) =>
			run(sim, "mvm.wave", wave("session-one", seconds, extra));
		expect(await send(10, { success: false })).toMatchObject({ record: false });
		// In a run of its own: a wave that counts makes this run's earlier ones count.
		expect(
			await send(20, { sessionKey: "session-two", unranked: "cheats" })
		).toMatchObject({ record: false });
		expect(await send(30, { unranked: undefined })).toMatchObject({
			record: false,
		});
		expect(await send(100)).toMatchObject({ best: null, record: true });
	});

	test("a record by a few milliseconds, also over a time in whole seconds", async () => {
		const sim = await server();
		const send = (ms: number) =>
			run(
				sim,
				"mvm.wave",
				wave("session-one", Math.round(ms / 1000), { durationMs: ms })
			);
		await run(sim, "mvm.wave", wave("session-one", 100));
		expect(await send(100_004)).toMatchObject({
			best: 100,
			bestMs: null,
			record: false,
		});
		expect(await send(99_987)).toMatchObject({ bestMs: null, record: true });
		expect(await send(99_987)).toMatchObject({ record: false });
		expect(await send(99_984)).toMatchObject({
			best: 100,
			bestMs: 99_987,
			record: true,
		});
		const rows = await NovusWaveModel.find({ steamId: A })
			.sort({ time: 1 })
			.lean();
		expect(rows.map(({ exact, time }) => [time, exact])).toEqual([
			[99.984, true],
			[99.987, true],
			[99.987, true],
			[100, undefined],
			[100.004, true],
		]);
	});

	test("a mission in milliseconds is the sum the plugin sent", async () => {
		const sim = await server();
		const done = (sessionKey: string, fightMs: number) =>
			run(sim, "mvm.mission.complete", {
				...RUN,
				durationSec: 400,
				fightMs,
				fightSec: Math.round(fightMs / 1000),
				players: [A],
				sessionKey,
				waves: 1,
			});
		expect(await done("session-one", 130_456)).toMatchObject({ record: true });
		expect(await done("session-two", 130_452)).toMatchObject({
			best: 130,
			bestMs: 130_456,
			record: true,
		});
		const rows = await NovusMissionCompletionModel.find({}).lean();
		expect(rows.map((r) => [r.time, r.fightTime, r.exact])).toEqual([
			[130.456, 130.456, true],
			[130.452, 130.452, true],
		]);
	});

	test("a time only compares within its mission, team size and x1000", async () => {
		const sim = await server();
		await run(sim, "mvm.wave", wave("session-one", 50));
		for (const payload of [
			wave("session-two", 100, {}, [A]),
			wave("session-two", 100, { x1000: true }),
			wave("session-two", 100, { popfile: "mvm_ma_test_normal" }),
			wave("session-two", 100, { wave: 2 }),
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one event after the other.
			expect(await run(sim, "mvm.wave", payload)).toMatchObject({
				best: null,
				record: true,
			});
		}
	});

	test("a time with the extended upgrades only compares with others like it", async () => {
		const sim = await server();
		const long = { extendedUpgrades: true };
		const send = (seconds: number, extra?: Record<string, unknown>) =>
			run(sim, "mvm.wave", wave("session-one", seconds, extra));
		await send(100);
		expect(await send(50, long)).toMatchObject({ best: null, record: true });
		expect(await send(60, long)).toMatchObject({ best: 50, record: false });
		expect(await send(90, { extendedUpgrades: false })).toMatchObject({
			best: 100,
			record: true,
		});
		expect(await NovusWaveModel.countDocuments(long)).toBe(4);
		expect(
			await NovusWaveModel.countDocuments({
				extendedUpgrades: { $exists: false },
			})
		).toBe(4);
		const done = (seconds: number, extra?: Record<string, unknown>) =>
			run(sim, "mvm.mission.complete", {
				...RUN,
				durationSec: seconds,
				players: [A, B],
				sessionKey: "session-one",
				waves: 1,
				...extra,
			});
		await done(100);
		expect(await done(50, long)).toMatchObject({ best: null, record: true });
	});

	test("a completion keeps the run's facts and each player's share of it", async () => {
		const sim = await server();
		await run(sim, "mvm.wave", {
			...wave("session-one", 40, { success: false }),
			players: [{ class: 7, classes: [3, 7], steamId: A }],
		});
		await run(sim, "mvm.wave", wave("session-one", 60, {}, [A]));
		await run(sim, "mvm.wave", wave("session-one", 70, { wave: 2 }));
		// A plugin from before the rule still sends the full run as durationSec.
		const complete = (sessionKey: string, fightSec: number) => ({
			...RUN,
			durationSec: 200,
			fightSec,
			players: [A, B],
			sessionKey,
			waves: 2,
		});
		expect(
			await run(sim, "mvm.mission.complete", complete("session-one", 130))
		).toMatchObject({ best: null, record: true });
		const rows = await NovusMissionCompletionModel.find({}).lean();
		expect(rows).toHaveLength(2);
		const of = (steamId: string) => rows.find((r) => r.steamId === steamId);
		expect(of(A)).toMatchObject({
			// A lost try's classes count too; the classes of a wave win over its last one.
			classes: [1, 3, 7],
			fightTime: 130,
			map: "mvm_ma_test",
			popfile: "mvm_ma_test_expert",
			teamSize: 2,
			time: 130,
			unranked: "",
			waves: 2,
			wavesPlayed: 2,
			x1000: false,
		});
		expect(of(B)).toMatchObject({ classes: [1], wavesPlayed: 1 });
		expect(
			await run(sim, "mvm.mission.complete", complete("session-two", 120))
		).toMatchObject({ best: 130, record: true });
		expect(
			await NovusWaveModel.countDocuments({ success: true, teamSize: 1 })
		).toBe(1);
	});
});

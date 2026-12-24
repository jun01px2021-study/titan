// The reads of the in-game records menu (#1913) end to end: the missions, the
// best runs of one with the player's own best, and one run.
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import { NovusMissionCompletionModel } from "@hype/db";
import type {
	MvmRecordsBoard,
	MvmRecordsList,
	MvmRecordsRun,
} from "@hype/game-contract";

import type { App } from "../../../app";
import { clearCache } from "../../stats/cache";
import {
	A,
	B,
	complete,
	FAST,
	FIELD,
	known,
	mvmServer,
	playWaves,
	run,
	WAVES,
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
		"NovusStarTimes",
		"NovusWave",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	clearCache();
});

const SOLO = "a".repeat(24);
const STRANGER = "76561198000007777";
const BOARD = `/mvm/records/board?mission=${FIELD.popfile}`;

async function read<T>(sim: SimServer, path: string): Promise<T> {
	clearCache();
	const res = await sim.request("GET", path);
	expect(res.status).toBe(200);
	return (await res.json()) as T;
}

/** A team of two with five stars, and a faster run of A alone with four. */
async function played(): Promise<SimServer> {
	const sim = await mvmServer(app);
	await known();
	await playWaves(sim, "session-one");
	await run(sim, "mvm.mission.complete", complete("session-one"));
	await NovusMissionCompletionModel.create({
		...FIELD,
		completedAt: new Date("2026-12-01T12:00:00Z"),
		exact: true,
		sessionId: SOLO,
		stars: 4,
		steamId: A,
		teamSize: 1,
		time: 900.25,
		unranked: "",
		waves: WAVES,
		wavesPlayed: WAVES,
	});
	return sim;
}

describe("the in-game records", () => {
	test("a mission has its best runs, its best waves and the player's own best", async () => {
		const sim = await played();
		const board = await read<MvmRecordsBoard>(sim, `${BOARD}&steamId=${A}`);
		const solo = { id: SOLO, ms: 900_250, seconds: 900, stars: 4, team: 1 };
		expect(board).toMatchObject({
			extended: false,
			groups: [{ extended: false, x1000: false }],
			mission: { id: FIELD.popfile, map: FIELD.map },
			own: solo,
			runs: [
				{ ...solo, who: "Name 21" },
				{ ms: 0, seconds: FAST, stars: 5, team: 2, who: "Name 01 +1" },
			],
			teams: [1, 2],
			x1000: false,
		});
		expect(board.runs).toHaveLength(2);
		expect(board.waves).toHaveLength(WAVES);
		expect(board.waves[0]).toMatchObject({
			ms: 0,
			seconds: 100,
			wave: 1,
			who: "Name 01 +1",
		});
	});

	test("a team size and a difficulty have their own", async () => {
		const sim = await played();
		const two = await read<MvmRecordsBoard>(
			sim,
			`${BOARD}&team=2&steamId=${A}`
		);
		expect(two.runs).toHaveLength(1);
		expect(two.own).toMatchObject({ seconds: FAST, stars: 5, team: 2 });
		const extended = await read<MvmRecordsBoard>(
			sim,
			`${BOARD}&extended=1&x1000=0&steamId=${A}`
		);
		expect(extended).toMatchObject({
			extended: true,
			groups: [{ extended: false, x1000: false }],
			own: null,
			runs: [],
			teams: [],
		});
	});

	test("a run the player was AFK in is not their own best", async () => {
		const sim = await played();
		await NovusMissionCompletionModel.updateOne(
			{ sessionId: SOLO, steamId: A },
			{ $set: { afk: true } }
		);
		const board = await read<MvmRecordsBoard>(sim, `${BOARD}&steamId=${A}`);
		expect(board.own).toMatchObject({ seconds: FAST, stars: 5, team: 2 });
	});

	test("without a player, or with one who never finished it, there is no own best", async () => {
		const sim = await played();
		expect((await read<MvmRecordsBoard>(sim, BOARD)).own).toBeNull();
		const other = await read<MvmRecordsBoard>(
			sim,
			`${BOARD}&steamId=${STRANGER}`
		);
		expect(other.own).toBeNull();
	});

	test("a mission nobody knows has an empty board, not a 404", async () => {
		const sim = await mvmServer(app);
		expect(await read<MvmRecordsBoard>(sim, `${BOARD}&steamId=${A}`)).toEqual({
			extended: false,
			groups: [],
			mission: { id: FIELD.popfile, map: "", name: FIELD.popfile },
			own: null,
			runs: [],
			teams: [],
			waves: [],
			x1000: false,
		});
	});

	test("a run has its players and its waves", async () => {
		const sim = await played();
		const board = await read<MvmRecordsBoard>(
			sim,
			`${BOARD}&team=2&steamId=${B}`
		);
		const id = board.own?.id ?? "";
		const one = await read<MvmRecordsRun>(sim, `/mvm/records/runs/${id}`);
		expect(one).toMatchObject({
			id,
			lostTries: 0,
			mission: { id: FIELD.popfile },
			ms: 0,
			seconds: FAST,
			stars: 5,
			team: 2,
		});
		expect(one.players.toSorted()).toEqual(["Name 01", "Name 21"]);
		expect(one.waves.map(({ seconds, wave }) => [wave, seconds])).toEqual(
			Array.from({ length: WAVES }, (_, i) => [i + 1, 100])
		);
		expect(one.at).toBeGreaterThan(0);
	});

	test("a run nobody finished is a 404", async () => {
		const sim = await mvmServer(app);
		const res = await sim.request("GET", `/mvm/records/runs/${SOLO}`);
		expect(res.status).toBe(404);
	});

	test("the list has the played missions, a map's, or what a search finds", async () => {
		const sim = await played();
		const ids = async (query: string) =>
			(
				await read<MvmRecordsList>(sim, `/mvm/records/missions${query}`)
			).items.map(({ id }) => id);
		const all = await read<MvmRecordsList>(sim, "/mvm/records/missions");
		expect(all.items).toMatchObject([
			{ id: FIELD.popfile, map: FIELD.map, runs: 2, stars: 5 },
		]);
		expect(await ids(`?map=${FIELD.map}`)).toContain(FIELD.popfile);
		// Every word counts, in any order and in any case.
		expect(await ids("?q=EXPERT%20ma_test")).toContain(FIELD.popfile);
		expect(await ids("?q=expert%20nothinglikethis")).toEqual([]);
		expect(await ids("?q=%21%3F")).toEqual([]);
	});
});

// A won mission mentions `!invite` once to each player, and never again (#2090).
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	GameRateWindowModel,
	NovusStarTimesModel,
	StoreItemModel,
} from "@hype/db";
import { type MvmLoad, PLAYERS_INVITE_NOTICE } from "@hype/game-contract";

import type { App } from "../../../app";
import {
	A,
	B,
	complete,
	FIELD,
	LOAD,
	mvmServer,
	oneRobot,
	playWaves,
} from "../testing/mvm";
import { clearGameDb, setupGameTests } from "../testing/setup";
import type { SimServer } from "../testing/sim";

let app: App;

setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests([
		"GamePlayerSocial",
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
	await StoreItemModel.create(
		(
			[
				["Common", 870],
				["Uncommon", 2515],
				["Rare", 2516],
				["Epic", 2517],
				["Legendary", 2518],
			] as const
		).map(([name, legacyId]) => ({
			legacyId,
			name: `${name} Chest`,
			quality: name.toLowerCase(),
			type: "chest",
		}))
	);
});

const sent = (load: MvmLoad) => NovusStarTimesModel.create({ ...FIELD, load });

/** The players finish the mission; who was told about invites. */
async function told(sim: SimServer, sessionKey: string, players = [A, B]) {
	await GameRateWindowModel.deleteMany({});
	await playWaves(sim, sessionKey, players.includes(B) ? undefined : 0);
	const row = sim.emit(
		"mvm.mission.complete",
		null,
		complete(sessionKey, { players })
	);
	const { responses, results } = await sim.flush();
	expect(results.get(sim.eventId(row.seq))?.status).toBe("applied");
	return responses
		.flatMap((response) => response.body?.notices ?? [])
		.filter(({ kind }) => kind === PLAYERS_INVITE_NOTICE)
		.map(({ steamId }) => steamId)
		.sort();
}

describe("the invite line after a won mission", () => {
	test("each player gets it once", async () => {
		await sent(LOAD);
		const sim = await mvmServer(app);
		expect(await told(sim, "session-one", [A])).toEqual([A]);
		// A had it: only B is new.
		expect(await told(sim, "session-two")).toEqual([B]);
		expect(await told(sim, "session-three")).toEqual([]);
	});

	test("not after a mission that is too short for rewards", async () => {
		await sent(oneRobot());
		const sim = await mvmServer(app);
		expect(await told(sim, "session-one")).toEqual([]);
	});
});

// Missions that ship with the servers after the pool for all was made (#2082):
// each goes on once, and one that staff took out stays out.
import {
	afterAll,
	beforeAll,
	beforeEach,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	GameServerModel,
	MissionPoolModel,
	MissionPoolVersionModel,
	mongoose,
	ServerLogModel,
} from "@hype/db";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../../testing/db";
import { missionNamesBefore } from "../map-pools/renames";
import { missionsForServer } from "./game-read";
import { importMissionPoolOnce } from "./import";
import { SHIPPED_MISSIONS } from "./lookup";
import { addShippedMissions, SHIPPED_SEEN_ID } from "./shipped";

setDefaultTimeout(60_000);

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
	await MissionPoolModel.init();
});

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

const MAP = "mvm_spacepost_rc1b";
const [NEW = "", TAKEN_OUT = "", STAYS = ""] = SHIPPED_MISSIONS.filter(
	(mission) => mission.map === MAP
).map((mission) => mission.name);

const without = (mission: string) => ({ $pull: { entries: { mission } } });

/** A pool from before `NEW` shipped, out of which staff took `TAKEN_OUT`. */
async function oldPool() {
	await importMissionPoolOnce();
	await MissionPoolVersionModel.updateMany({}, without(NEW));
	await MissionPoolModel.updateMany({}, without(NEW));
	await MissionPoolModel.updateMany({}, without(TAKEN_OUT));
}

async function playedOnMap(): Promise<string[]> {
	const address = "203.0.113.7:27015";
	const server =
		(await GameServerModel.findOne({ address })) ??
		(await GameServerModel.create({ address, region: "SEA" }));
	const { missions } = await missionsForServer(String(server._id));
	return (missions ?? [])
		.map((mission) => mission.name)
		.filter((name) => [NEW, STAYS, TAKEN_OUT].includes(name));
}

test("a new mission goes on for all servers, once", async () => {
	expect(STAYS).not.toBe("");
	await oldPool();
	expect(await playedOnMap()).toEqual([STAYS]);

	expect(await addShippedMissions()).toEqual({ missions: [NEW], revision: 2 });
	expect((await playedOnMap()).toSorted()).toEqual([NEW, STAYS].toSorted());
	expect(await MissionPoolVersionModel.countDocuments({})).toBe(2);
	const logs = await ServerLogModel.find().lean();
	expect(
		logs.filter((log) => log.message.endsWith("ship with the servers: 1"))
	).toHaveLength(1);

	expect(await addShippedMissions()).toBeNull();
	expect(await MissionPoolVersionModel.countDocuments({})).toBe(2);
});

test("a mission that staff took out stays out when others come", async () => {
	await oldPool();
	await addShippedMissions();
	await MissionPoolModel.updateMany({}, without(NEW));
	// The next deploy has another list.
	await mongoose.connection
		.collection<{ _id: string }>("data_migrations")
		.updateOne({ _id: SHIPPED_SEEN_ID }, { $set: { hash: "older" } });
	expect(await addShippedMissions()).toBeNull();
	expect(await playedOnMap()).toEqual([STAYS]);
});

test("a mission under its name from before a rename is not new", async () => {
	const renamed = SHIPPED_MISSIONS.find(
		(mission) => missionNamesBefore(mission.name).length > 0
	);
	const now = renamed?.name ?? "";
	const [before = ""] = missionNamesBefore(now);
	expect(before).not.toBe("");
	await importMissionPoolOnce();
	const rename = { $set: { "entries.$[entry].mission": before } };
	const which = { arrayFilters: [{ "entry.mission": now }] };
	await MissionPoolVersionModel.updateMany({}, rename, which);
	await MissionPoolModel.updateMany({}, rename, which);
	expect(await addShippedMissions()).toBeNull();
});

test("no pool for all is left as it is: everything plays", async () => {
	expect(await addShippedMissions()).toBeNull();
	expect(await MissionPoolModel.countDocuments({})).toBe(0);
	expect(await ServerLogModel.countDocuments({})).toBe(0);
});

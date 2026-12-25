// A mission file staff upload for a map that is there already
// (titantf/titan#690): what is taken, what is refused and in which words, and
// where it plays after that.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	newBot,
	newMission,
	newWave,
	newWaveSpawn,
} from "@hype/contracts/mvm/mission";
import { exportPop } from "@hype/contracts/mvm/pop-export";
import type { MissionUploadResult } from "@hype/contracts/staff-mission-uploads";

import {
	buildApp,
	connect,
	db,
	disconnect,
	errorCode,
	freshData,
	logMessages,
	STAFF_STEAM,
	send,
} from "./maps-commands.testing";

const {
	GameServerModel,
	MissionPoolModel,
	RoleGrantModel,
	ServerMissionModel,
} = db;
const admin = buildApp("admin");
const PATH = "/admin/mission-uploads";
const FILE = "mvm_alps_adv_made_by_staff.pop";
const NAME = "mvm_alps_adv_made_by_staff";
const EVERYWHERE = [{ scope: "global" }];

const POP = exportPop({
	...newMission(),
	waves: [
		{
			...newWave(),
			spawns: [{ ...newWaveSpawn(), spawner: newBot() }],
		},
	],
});

beforeAll(connect, 60_000);
beforeEach(freshData);
afterAll(disconnect);

const upload = (body: Record<string, unknown> = {}, app = admin) =>
	send(app, "POST", PATH, {
		file: FILE,
		targets: EVERYWHERE,
		text: POP,
		...body,
	});
const addServer = async () =>
	String(
		(
			await GameServerModel.create({
				address: "203.0.113.7:27015",
				region: "SEA",
			})
		)._id
	);

/** The message of a refusal, after its status is checked. */
async function refusal(body: Record<string, unknown>, status = 400) {
	const res = await upload(body);
	expect(res.status).toBe(status);
	expect(await ServerMissionModel.countDocuments({ name: NAME })).toBe(0);
	return ((await res.json()) as { error: { message: string } }).error.message;
}

describe("what is taken", () => {
	test("a mission for a map we have, on for every server", async () => {
		await addServer();
		const res = await upload();
		expect(res.status).toBe(201);
		const saved = (await res.json()) as MissionUploadResult;
		expect(saved.added).toEqual([{ scope: "global" }]);
		expect(saved.alreadyThere).toEqual([]);
		expect(saved.mission).toMatchObject({
			map: "mvm_alps",
			name: NAME,
			tier: "advanced",
			waves: 1,
		});
		const row = await ServerMissionModel.findOne({ name: NAME })
			.select("+popfile")
			.lean();
		expect(row).toMatchObject({ map: "mvm_alps", popfile: POP });
		const pools = await MissionPoolModel.find().lean();
		expect(JSON.stringify(pools)).toContain(NAME);
		expect(
			(await logMessages()).some((line) =>
				line.includes(`uploaded mission ${NAME} for mvm_alps`)
			)
		).toBe(true);
	});
});

describe("what is refused", () => {
	test("a wrong file, and a map that is not there", async () => {
		expect(await refusal({ file: "mvm_alps.bsp" })).toContain(
			"is not a .pop file"
		);
		expect(await refusal({ file: "mvm_alps_pack.zip" })).toContain(
			"is an archive"
		);
		expect(await refusal({ file: "mvm_nowhere_adv_x.pop" })).toContain(
			"None of our maps fits"
		);
		await refusal({ text: "" });
		await refusal({ text: "this is no mission" });
		await refusal({ targets: [] });
	});

	test("a name that is in use: ours, or uploaded before", async () => {
		const shipped = await upload({
			file: "mvm_alps_int_siege_of_the_week.pop",
		});
		expect(shipped.status).toBe(409);
		expect(await errorCode(shipped)).toBe("MISSION_NAME_TAKEN");
		expect((await upload()).status).toBe(201);
		const again = await upload({ file: FILE.toUpperCase() });
		expect(again.status).toBe(409);
		expect(await errorCode(again)).toBe("MISSION_NAME_TAKEN");
	});

	test("everyone but admins, and admins outside their servers", async () => {
		expect((await upload({}, buildApp("mod"))).status).toBe(403);
		const server = await addServer();
		await RoleGrantModel.create({
			flags: "b",
			nickname: "limited",
			servers: [server],
			steamId: STAFF_STEAM,
		});
		await GameServerModel.create({
			address: "203.0.113.8:27015",
			region: "SEA",
		});
		const res = await upload();
		expect(res.status).toBe(403);
		expect(await errorCode(res)).toBe("OUTSIDE_STAFF_SCOPE");
		expect(await ServerMissionModel.countDocuments({ name: NAME })).toBe(0);
	});
});

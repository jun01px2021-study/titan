// Daily contracts count real players only, on the API's side too
// (titantf/titan#1607): progress a server sends from MvM for such a contract is
// refused, what was earned before stays, and an MvM server hands out contracts
// that count there.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import {
	GameQuestDefModel,
	GameQuestStateModel,
	GameServerModel,
	type mongoose,
	PlayerQuestModel,
	ProfileModel,
	QuestModel,
} from "@hype/db";
import { QuestsSectionSchema } from "@hype/game-contract";

import type { App } from "../../../app";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";

const A = "76561198000004321";
const GENERAL = "Explosive Weapon Eliminations";
const ROBOTS = "Eliminate Robots";

let app: App;
let legacyId = 19_000;

beforeAll(async () => {
	app = await setupGameTests(["PlayerQuest", "Quest"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

async function quest(description: string) {
	legacyId += 1;
	const q = await QuestModel.create({
		description,
		enabled: true,
		legacyId,
		points: 25,
		reward: 5,
	});
	await GameQuestDefModel.create({
		code: "kill",
		questId: q._id,
		retired: false,
		type: "PvP",
	});
	return q._id as mongoose.Types.ObjectId;
}

async function server(tags: string[], map: string) {
	const sim = await createSimServer(app);
	await GameServerModel.updateOne({ _id: sim.serverId }, { $set: { tags } });
	sim.map = map;
	return sim;
}

/** Join, hold the contract at 3 of 25, and let the server send 4 more. */
async function progressOn(description: string, tags: string[], map: string) {
	const sim = await server(tags, map);
	sim.connect(A);
	await sim.flush();
	const profile = await ProfileModel.findOne({ steamId: A }).lean();
	await GameQuestStateModel.updateOne(
		{ userId: profile?.userId },
		{ $set: { lastDropAt: new Date(), steamId: A } },
		{ upsert: true }
	);
	const held = await PlayerQuestModel.create({
		progress: 3,
		questId: await quest(description),
		receivedAt: new Date(Date.now() - 60_000),
		status: 0,
		steamId: A,
		userId: profile?.userId,
	});
	sim.counter(A, `quest:${held._id}`, 4);
	sim.flushCounters(A);
	await sim.flush();
	const after = await PlayerQuestModel.findById(held._id).lean();
	return { progress: after?.progress, sim };
}

describe("daily contracts count real players only", () => {
	test("progress from an MvM server is refused, the earlier progress stays", async () => {
		const { progress } = await progressOn(GENERAL, ["mvm"], "mvm_ghost_town");
		expect(progress).toBe(3);
	});

	test("progress from an mvm_ map is refused whatever the server's tags", async () => {
		const { progress } = await progressOn(GENERAL, [], "mvm_decoy");
		expect(progress).toBe(3);
	});

	test("progress from a normal server counts, and the text says who does", async () => {
		const { progress, sim } = await progressOn(GENERAL, [], "pl_upward");
		expect(progress).toBe(7);
		const snap = await sim.snapshot(A, { sections: ["quests"] });
		const sections = snap.body?.sections as Record<string, unknown>;
		const { items } = QuestsSectionSchema.parse(sections.quests);
		expect(items[0]?.filter?.target?.kind).toBe("human");
		expect(JSON.stringify(items[0])).toContain(`${GENERAL} (real players)`);
	});

	test("a robot contract keeps counting on an MvM server", async () => {
		const { progress } = await progressOn(ROBOTS, ["mvm"], "mvm_ghost_town");
		expect(progress).toBe(7);
	});

	test("an MvM server hands out a contract that counts there", async () => {
		await Promise.all([quest(GENERAL), quest(GENERAL), quest(GENERAL)]);
		const robots = await quest(ROBOTS);
		const sim = await server(["mvm"], "mvm_ghost_town");
		sim.connect(A);
		await sim.flush();
		const held = await PlayerQuestModel.find({ steamId: A }).lean();
		expect(held.map((q) => String(q.questId))).toEqual([String(robots)]);
	});
});

// Daily contracts made on the website (#1699), from the editor to the game: a
// new one drops and counts, a player who holds a changed or removed one keeps
// its goal, objective and reward, and nothing of the history is deleted.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import type { DailyContractInput } from "@hype/contracts/daily-contracts";
import {
	GameQuestStateModel,
	LawModuleModel,
	PlayerQuestModel,
	ProfileModel,
	QuestModel,
	QuestReportModel,
} from "@hype/db";
import { QuestsSectionSchema } from "@hype/game-contract";

import type { App } from "../../app";
import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { createSimServer, type SimServer } from "../game/testing/sim";
import { input, STAFF, TASK } from "./quest-admin.fixtures";

const A = "76561198000004321";
const DAY = 86_400_000;

let app: App;
let admin: typeof import("./quest-admin");
let lists: typeof import("./quests");

beforeAll(async () => {
	app = await setupGameTests(["PlayerQuest", "Quest"]);
	admin = await import("./quest-admin");
	lists = await import("./quests");
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	await LawModuleModel.create([{ code: "kill" }, { code: "damage" }]);
});

const add = async (fields: Partial<DailyContractInput> = {}) =>
	(await admin.createDailyContract(input(fields), STAFF)).id;

const profileOf = () => ProfileModel.findOne({ steamId: A }).lean();

/** On a normal server with no contract, and no drop during the test. */
async function joined(): Promise<SimServer> {
	const sim = await createSimServer(app);
	sim.map = "pl_upward";
	sim.connect(A);
	await sim.flush();
	await PlayerQuestModel.deleteMany({ steamId: A });
	await GameQuestStateModel.updateOne(
		{ userId: (await profileOf())?.userId },
		{ $set: { lastDropAt: new Date(), steamId: A } },
		{ upsert: true }
	);
	return sim;
}

async function hold(questId: string, progress = 0): Promise<string> {
	const row = await PlayerQuestModel.create({
		progress,
		questId,
		receivedAt: new Date(Date.now() - 60_000),
		status: 0,
		steamId: A,
		userId: (await profileOf())?.userId,
	});
	return String(row._id);
}

async function count(sim: SimServer, heldId: string, points: number) {
	sim.counter(A, `quest:${heldId}`, points);
	sim.flushCounters(A);
	await sim.flush();
	// The check of every 5 minutes: it completes and pays what is full.
	sim.counter(A, "quest:drop", 1);
	sim.flushCounters(A);
	await sim.flush();
}

async function inGame(sim: SimServer) {
	const snap = await sim.snapshot(A, { sections: ["quests"] });
	const sections = snap.body?.sections as Record<string, unknown>;
	return QuestsSectionSchema.parse(sections.quests).items;
}

describe("a new daily contract", () => {
	test("drops for a player and counts", async () => {
		const id = await add({ description: "", goal: 5 });
		const sim = await createSimServer(app);
		sim.map = "pl_upward";
		sim.connect(A);
		await sim.flush();
		const held = await PlayerQuestModel.findOne({ steamId: A }).lean();
		expect(String(held?.questId)).toBe(id);
		sim.counter(A, `quest:${held?._id}`, 3);
		sim.flushCounters(A);
		await sim.flush();
		const after = await PlayerQuestModel.findById(held?._id).lean();
		expect(after?.progress).toBe(3);
		// No words of its own: the words of the objective.
		expect((await inGame(sim))[0]?.description).toStartWith("Kills");
	});

	test("does not drop while it is off, too early, over or removed", async () => {
		await add({ enabled: false });
		await add({ startsAt: new Date(Date.now() + DAY) });
		await add({ endsAt: new Date(Date.now() - DAY) });
		await admin.removeDailyContract(await add(), STAFF);
		const sim = await createSimServer(app);
		sim.connect(A);
		await sim.flush();
		expect(await PlayerQuestModel.countDocuments({ steamId: A })).toBe(0);
	});

	test("pays a reward of its own", async () => {
		const id = await add({ goal: 5, pay: { battlepassXp: 9, gems: 7, xp: 0 } });
		const sim = await joined();
		const gems = (await profileOf())?.gems ?? 0;
		await count(sim, await hold(id), 5);
		expect(((await profileOf())?.gems ?? 0) - gems).toBe(7);
	});
});

describe("a player who holds the contract", () => {
	test("keeps goal, objective and reward when staff change them", async () => {
		const id = await add();
		const sim = await joined();
		const old = await hold(id, 3);
		const done = await PlayerQuestModel.create({
			questId: id,
			status: 1,
			steamId: A,
		});
		await admin.updateDailyContract(
			id,
			input({
				goal: 5000,
				hard: true,
				task: { ...TASK, code: "damage" },
			}),
			STAFF
		);
		const fresh = await hold(id);

		const items = await inGame(sim);
		expect(items.find((q) => q.id === old)).toMatchObject({
			code: "kill",
			goal: 25,
			hard: false,
			progress: 3,
			reward: { gems: 100 },
		});
		expect(items.find((q) => q.id === fresh)).toMatchObject({
			code: "damage",
			goal: 5000,
			hard: true,
			reward: { gems: 200 },
		});
		// The website shows the same, and a finished one is left alone.
		const onSite = await lists.activeQuests(String(STAFF.id), A);
		expect(onSite.map((q) => q.points)).toEqual([25, 5000]);
		const row = await PlayerQuestModel.findById(done._id).lean();
		expect(row?.held ?? null).toBeNull();

		const gems = (await profileOf())?.gems ?? 0;
		await count(sim, old, 22);
		const finished = await PlayerQuestModel.findById(old).lean();
		expect(finished?.status).toBe(1);
		expect(((await profileOf())?.gems ?? 0) - gems).toBe(100);
	});

	test("keeps a normal one when staff make it a Titan+ contract (#370)", async () => {
		const id = await add();
		const sim = await joined();
		const old = await hold(id);
		await admin.updateDailyContract(id, input({ plusOnly: true }), STAFF);
		expect((await admin.dailyContractForEdit(id)).plusOnly).toBe(true);
		expect((await lists.allQuests())[0]?.plusOnly).toBe(true);
		// Without Titan+ the old one still counts; a new one waits.
		await hold(id);
		expect(await inGame(sim)).toMatchObject([
			{ id: old, reward: { gems: 100 } },
		]);
		await count(sim, old, 25);
		expect((await PlayerQuestModel.findById(old).lean())?.status).toBe(1);
	});

	test("keeps its reward when staff give or take a rarity (#193)", async () => {
		const id = await add();
		const sim = await joined();
		const plain = await hold(id);
		await admin.updateDailyContract(id, input({ rarity: "Rare" }), STAFF);
		const rare = await hold(id);
		await admin.updateDailyContract(id, input({ rarity: "Epic" }), STAFF);
		const items = await inGame(sim);
		const itemOf = (held: string) => items.find((q) => q.id === held);
		expect(itemOf(plain)).toMatchObject({ reward: { gems: 100 } });
		expect(itemOf(plain)).not.toHaveProperty("rarity");
		expect(itemOf(rare)).toMatchObject({
			rarity: "Rare",
			reward: { gems: 150 },
		});
		const onSite = await lists.activeQuests(String(STAFF.id), A);
		expect(onSite.map((q) => q.rarity)).toEqual([undefined, "Rare"]);

		const gems = (await profileOf())?.gems ?? 0;
		await count(sim, rare, 25);
		expect(((await profileOf())?.gems ?? 0) - gems).toBe(150);
	});

	test("keeps the first terms after a second change", async () => {
		const id = await add();
		await joined();
		const held = await hold(id);
		await admin.updateDailyContract(id, input({ goal: 50 }), STAFF);
		await admin.updateDailyContract(id, input({ goal: 75 }), STAFF);
		const row = await PlayerQuestModel.findById(held).lean();
		expect(row?.held).toMatchObject({ points: 25 });
	});

	test("gets corrected words, as they change no goal", async () => {
		const id = await add({ description: "Get kils" });
		const sim = await joined();
		await hold(id);
		await admin.updateDailyContract(id, input(), STAFF);
		expect((await inGame(sim))[0]?.description).toStartWith("Get kills");
	});

	test("keeps progress and history when staff remove it", async () => {
		const id = await add();
		const sim = await joined();
		const held = await hold(id, 24);
		await PlayerQuestModel.create({ questId: id, status: 1, steamId: A });
		await QuestReportModel.create({ questId: id, steamId: A });

		await admin.removeDailyContract(id, STAFF);
		expect(await PlayerQuestModel.countDocuments({ questId: id })).toBe(2);
		expect(await QuestReportModel.countDocuments({ questId: id })).toBe(1);
		expect(await QuestModel.countDocuments({ _id: id })).toBe(1);
		expect(await lists.allQuests()).toEqual([]);
		expect(await lists.reportedQuests()).toEqual([]);
		expect((await inGame(sim))[0]).toMatchObject({ goal: 25, progress: 24 });

		const gems = (await profileOf())?.gems ?? 0;
		await count(sim, held, 1);
		const row = await PlayerQuestModel.findById(held).lean();
		expect(row?.status).toBe(1);
		expect(((await profileOf())?.gems ?? 0) - gems).toBe(100);
	});
});

// Time limits of daily contracts (#349): the clock starts when a player gets
// one, late progress does not pay, and one that is over leaves the lists at
// once and its slot at the next drop check. Without a limit nothing expires.
//
// Run: TEST_DATABASE_URL=mongodb://127.0.0.1:27017/hype_test_game_quests-law?replicaSet=rs0 \
//      bun test src/services/game/quests-law/quest-expiry
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import {
	GameQuestDefModel,
	GameQuestStateModel,
	type mongoose,
	PlayerQuestModel,
	ProfileModel,
	QuestModel,
} from "@hype/db";
import { LIMITS, QuestsSectionSchema } from "@hype/game-contract";

import type { App } from "../../../app";
import { buildHub } from "../../progression/hub/hub";
import { activeQuests } from "../../progression/quests";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { expiryOf, isOver } from "./quest-expiry";

const A = "76561198000004322";
const SECOND = 1000;
const HOUR = 3600 * SECOND;

let app: App;

beforeAll(async () => {
	app = await setupGameTests(["PlayerQuest", "Quest"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

type Oid = mongoose.Types.ObjectId;

let legacyCounter = 9900;

async function quest(timeLimitHours?: number): Promise<Oid> {
	legacyCounter += 1;
	const q = await QuestModel.create({
		description: `Quest ${legacyCounter}`,
		enabled: true,
		legacyId: legacyCounter,
		points: 10,
		reward: 5,
		timeLimitHours,
	});
	await GameQuestDefModel.create({
		code: "kill",
		questId: q._id,
		retired: false,
		type: "PvP",
	});
	return q._id as Oid;
}

const profileOf = async () => {
	const profile = await ProfileModel.findOne({ steamId: A }).lean<{
		gems?: number;
		userId: Oid;
	}>();
	if (!profile) {
		throw new Error("no profile");
	}
	return profile;
};

const gems = async () => (await profileOf()).gems ?? 0;

/** The last drop was `hours` ago; the next is due after 3. */
const lastDrop = async (hours: number) =>
	GameQuestStateModel.updateOne(
		{ userId: (await profileOf()).userId },
		{ $set: { lastDropAt: new Date(Date.now() - hours * HOUR), steamId: A } },
		{ upsert: true }
	);

/** On a server for almost 10 minutes, with no contract and no drop due. */
async function joined(): Promise<SimServer> {
	const sim = await createSimServer(app);
	// The oldest a new install's first event may be, less some seconds.
	sim.connect(A, undefined, sim.now() - LIMITS.firstSeenSlackSeconds + 10);
	await sim.flush();
	await PlayerQuestModel.deleteMany({ steamId: A });
	await lastDrop(0);
	return sim;
}

/** Holds `questId`; its time ends in `seconds` (negative: it ran out). */
async function hold(questId: Oid, seconds: number | null, progress = 0) {
	const row = await PlayerQuestModel.create({
		...(seconds !== null && {
			expiresAt: new Date(Date.now() + seconds * SECOND),
		}),
		progress,
		questId,
		receivedAt: new Date(Date.now() - HOUR),
		status: 0,
		steamId: A,
		userId: (await profileOf()).userId,
	});
	return String(row._id);
}

const rowOf = (id: string) => PlayerQuestModel.findById(id).lean();

async function check(sim: SimServer) {
	sim.counter(A, "quest:drop", 1);
	sim.flushCounters(A);
	await sim.flush();
}

/** Points made from `ago` seconds ago until now. */
async function score(sim: SimServer, id: string, ago: number) {
	sim.counter(A, `quest:${id}`, 10);
	sim.flushCounters(A, { from: sim.now() - ago, to: sim.now() });
	await sim.flush();
}

async function inGame(sim: SimServer) {
	const snap = await sim.snapshot(A, { sections: ["quests"] });
	const sections = snap.body?.sections as Record<string, unknown>;
	return QuestsSectionSchema.parse(sections.quests).items;
}

const onSite = async () => {
	const { contracts } = await buildHub(String((await profileOf()).userId));
	return contracts.filter((c) => c.kind === "quest");
};

describe("the clock (#349)", () => {
	test("is whole seconds, and none without a limit", () => {
		const at = new Date("2026-12-24T10:00:00.700Z");
		expect(expiryOf(at, 2)?.toISOString()).toBe("2026-12-24T12:00:00.000Z");
		expect(expiryOf(at, null)).toBeNull();
		expect(expiryOf(at, undefined)).toBeNull();
		expect(isOver({ expiresAt: at }, at)).toBe(true);
		expect(isOver({ expiresAt: at }, new Date(at.getTime() - 1))).toBe(false);
		expect(isOver({}, at)).toBe(false);
		expect(isOver({ expiresAt: null }, at)).toBe(false);
	});

	test("starts when the player gets it; the game and the site show its end", async () => {
		await quest(12);
		const sim = await createSimServer(app);
		sim.connect(A);
		await sim.flush();
		const row = await PlayerQuestModel.findOne({ steamId: A }).lean();
		const got = row?.receivedAt?.getTime() ?? 0;
		const ends = Math.floor((got + 12 * HOUR) / SECOND);
		expect(got).toBeGreaterThan(0);
		expect(row?.expiresAt?.getTime()).toBe(ends * SECOND);
		expect((await inGame(sim))[0]?.expiresAt).toBe(ends);
		const [card] = await onSite();
		expect(card?.deadline).toBe(new Date(ends * SECOND).toISOString());
	});

	test("a later change by staff is for new ones only", async () => {
		const id = await quest(12);
		const sim = await joined();
		const held = await hold(id, 3600);
		const before = (await rowOf(held))?.expiresAt;
		await QuestModel.updateOne({ _id: id }, { $set: { timeLimitHours: 1 } });
		await check(sim);
		expect((await rowOf(held))?.expiresAt).toEqual(before);
	});
});

describe("without a time limit", () => {
	test("a contract never expires, also an old row", async () => {
		const id = await quest();
		const sim = await joined();
		const held = await hold(id, null);
		await PlayerQuestModel.updateOne(
			{ _id: held },
			{ $set: { receivedAt: new Date(Date.now() - 9000 * HOUR) } }
		);
		await check(sim);
		expect((await rowOf(held))?.status).toBe(0);
		expect((await inGame(sim))[0]).toMatchObject({ expiresAt: null, id: held });
		expect((await onSite())[0]?.deadline).toBeNull();
		await score(sim, held, 15);
		expect((await rowOf(held))?.status).toBe(1);
	});
});

describe("when the time runs out", () => {
	test("points made after it do not complete or pay it", async () => {
		const sim = await joined();
		const held = await hold(await quest(12), -60, 5);
		const had = await gems();
		await score(sim, held, 15);
		expect(await rowOf(held)).toMatchObject({ progress: 5, status: 4 });
		expect(await gems()).toBe(had);
	});

	test("points made just before it still pay when they arrive after it", async () => {
		const sim = await joined();
		const held = await hold(await quest(12), -10);
		const had = await gems();
		await score(sim, held, 60);
		expect((await rowOf(held))?.status).toBe(1);
		expect((await gems()) - had).toBe(100);
	});

	test("one that was full in time is paid at the check", async () => {
		const sim = await joined();
		const held = await hold(await quest(12), -60, 10);
		const had = await gems();
		await check(sim);
		expect((await rowOf(held))?.status).toBe(1);
		expect((await gems()) - had).toBe(100);
	});

	test("it frees its slot for a new one at the same check", async () => {
		const sim = await joined();
		const first = await quest(12);
		const others = await Promise.all([1, 2, 3, 4].map(() => quest()));
		const held = await hold(first, -60);
		for (const id of others) {
			// biome-ignore lint/performance/noAwaitInLoops: rows in a fixed order
			await hold(id, null);
		}
		await quest();
		await lastDrop(4);
		await check(sim);
		expect((await rowOf(held))?.status).toBe(4);
		const items = await inGame(sim);
		expect(items).toHaveLength(5);
		expect(items.map((q) => q.id)).not.toContain(held);
	});

	test("the next one still waits for the 3 hours between drops", async () => {
		const sim = await joined();
		const held = await hold(await quest(12), -60);
		await check(sim);
		expect((await rowOf(held))?.status).toBe(4);
		expect(await inGame(sim)).toEqual([]);
	});

	test("the website hides it at once, without the player in game", async () => {
		await joined();
		const over = await hold(await quest(12), -1);
		const open = await hold(await quest(12), 3600);
		expect((await rowOf(over))?.status).toBe(0);
		expect((await onSite()).map((c) => c.id)).toEqual([open]);
		const { userId } = await profileOf();
		expect(await activeQuests(String(userId), A)).toHaveLength(1);
	});

	test("it cannot be replaced", async () => {
		const sim = await joined();
		const held = await hold(await quest(12), -60);
		await quest();
		sim.emit("quests.replace", A, { mode: "same", playerQuestId: held });
		await sim.flush();
		expect((await rowOf(held))?.status).not.toBe(3);
		expect(await PlayerQuestModel.countDocuments({ steamId: A })).toBe(1);
	});
});

// Quests already at their goal (#1434): the plugin sends only the progress
// still missing, so a quest that arrived full gets no counter. The drop check,
// quests.replace and `settleFullQuests` complete and pay it instead, once.
//
// Run: TEST_DATABASE_URL=mongodb://127.0.0.1:27017/hype_test_game_quests-law?replicaSet=rs0 \
//      bun test src/services/game/quests-law/settle-full
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import {
	GameQuestDefModel,
	GameQuestStateModel,
	type mongoose,
	PlayerQuestModel,
	ProfileModel,
	QuestModel,
} from "@hype/db";
import { type EventResult, QUESTS } from "@hype/game-contract";

import type { App } from "../../../app";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { settleFullQuests } from "./settle-full";

const A = "76561198000004321";
const B = "76561198000000001";

let app: App;

beforeAll(async () => {
	app = await setupGameTests(["PlayerQuest", "Quest"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

type Oid = mongoose.Types.ObjectId;

let legacyCounter = 9500;

async function quest(
	fields: {
		code?: string;
		description?: string;
		enabled?: boolean;
		points?: number;
		retired?: boolean;
		reward?: number;
		type?: string;
	} = {}
): Promise<Oid> {
	legacyCounter += 1;
	const q = await QuestModel.create({
		description: fields.description ?? `Quest ${legacyCounter}`,
		enabled: fields.enabled ?? true,
		legacyId: legacyCounter,
		points: fields.points ?? 10,
		reward: fields.reward ?? 5,
	});
	await GameQuestDefModel.create({
		code: fields.code ?? "kill",
		questId: q._id,
		retired: fields.retired ?? false,
		type: fields.type ?? "PvP",
	});
	return q._id as Oid;
}

const profileOf = (steamId: string) =>
	ProfileModel.findOne({ steamId }).lean<{
		credits?: number;
		gems?: number;
		score?: number;
		stats?: { questsCompleted?: number };
		userId: Oid;
	}>();

async function joined(sim: SimServer, ...steamIds: string[]) {
	for (const id of steamIds) {
		sim.connect(id);
	}
	// More than 2 sessions need a heartbeat to corroborate presence (§5.4).
	if (steamIds.length > 2) {
		await sim.heartbeat();
	}
	await sim.flush();
}

async function run(
	sim: SimServer,
	type: string,
	steamId: string | null,
	payload: Record<string, unknown>,
	options: { immediate?: boolean; occurredAt?: number } = {}
): Promise<EventResult | undefined> {
	const row = sim.emit(type, steamId, payload, options);
	const { results } = await sim.flush();
	return results.get(sim.eventId(row.seq));
}

async function activeQuests(steamId: string) {
	return await PlayerQuestModel.find({ status: 0, steamId })
		.sort({ receivedAt: 1, _id: 1 })
		.lean();
}

/** Give a player an active quest directly (as the website import would). */
async function hold(steamId: string, questId: Oid, progress = 0) {
	const p = await profileOf(steamId);
	const pq = await PlayerQuestModel.create({
		progress,
		questId,
		receivedAt: new Date(Date.now() - 60_000),
		status: 0,
		steamId,
		userId: p?.userId,
	});
	return String(pq._id);
}

/** Mark the player's last drop as recent so no drop happens during a test. */
async function noDrop(steamId: string) {
	const p = await profileOf(steamId);
	await GameQuestStateModel.updateOne(
		{ userId: p?.userId },
		{ $set: { lastDropAt: new Date(), steamId } },
		{ upsert: true }
	);
}

describe("quests already at their goal (#1434)", () => {
	/** `quest:drop`, the tick the plugin sends every 5 minutes. */
	async function tick(
		sim: SimServer,
		options: { concurrent?: number; duplicate?: boolean } = {}
	) {
		sim.counter(A, "quest:drop", 1);
		sim.flushCounters(A);
		await sim.flush(options);
	}

	test("the next check completes them, pays once and frees the slot", async () => {
		const over = await quest({ points: 35_000, reward: 5 });
		const exact = await quest({ points: 10, reward: 10 });
		const open = await quest({ points: 10 });
		const sim = await createSimServer(app);
		await joined(sim, A);
		await PlayerQuestModel.deleteMany({ steamId: A });
		await noDrop(A);
		const overId = await hold(A, over, 73_844);
		const exactId = await hold(A, exact, 10);
		const openId = await hold(A, open, 9);
		const before = await profileOf(A);

		await tick(sim, { concurrent: 4 });
		await sim.drain();
		await tick(sim, { duplicate: true });

		const rows = await PlayerQuestModel.find({
			_id: { $in: [overId, exactId] },
		}).lean();
		expect(rows.map((r) => r.status)).toEqual([1, 1]);
		expect(rows.every((r) => r.completedAt)).toBe(true);
		expect((await activeQuests(A)).map((q) => String(q._id))).toEqual([openId]);
		const after = await profileOf(A);
		// Normal 100 + HARD 200 gems, once.
		expect((after?.gems ?? 0) - (before?.gems ?? 0)).toBe(300);
		expect(after?.stats?.questsCompleted).toBe(2);
	});

	test("joining a server completes them and drops a new quest in the free slot", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		const held = await Promise.all(
			// The full one left the pool, so the drop can only be the spare.
			Array.from({ length: QUESTS.maxActive }, (_, i) =>
				quest({ enabled: i > 0, points: 10 })
			)
		);
		const spare = await quest({ points: 10 });
		await GameQuestStateModel.deleteMany({ steamId: A });
		const ids: string[] = [];
		for (const [i, q] of held.entries()) {
			// biome-ignore lint/performance/noAwaitInLoops: fixture setup, in order
			ids.push(await hold(A, q, i === 0 ? 25 : 0));
		}
		const other = await createSimServer(app);
		await joined(other, A);
		expect((await PlayerQuestModel.findById(ids[0]).lean())?.status).toBe(1);
		const active = await activeQuests(A);
		expect(active).toHaveLength(QUESTS.maxActive);
		expect(active.map((q) => String(q.questId))).toContain(String(spare));
	});

	test("a retired quest at its goal is paid, not thrown away", async () => {
		const old = await quest({ points: 10, retired: true, reward: 5 });
		const sim = await createSimServer(app);
		await joined(sim, A);
		await noDrop(A);
		const id = await hold(A, old, 12);
		const before = await profileOf(A);
		await tick(sim);
		expect((await PlayerQuestModel.findById(id).lean())?.status).toBe(1);
		const after = await profileOf(A);
		expect((after?.gems ?? 0) - (before?.gems ?? 0)).toBe(100);
	});

	test("replacing a quest at its goal pays it", async () => {
		const done = await quest({ points: 10, reward: 5 });
		const sim = await createSimServer(app);
		await joined(sim, A);
		await PlayerQuestModel.deleteMany({ steamId: A });
		await noDrop(A);
		await quest({ points: 10 });
		const id = await hold(A, done, 11);
		const before = await profileOf(A);
		const result = await run(
			sim,
			"quests.replace",
			A,
			{ mode: "same", playerQuestId: id },
			{ immediate: true }
		);
		expect(result?.status).toBe("applied");
		expect((await PlayerQuestModel.findById(id).lean())?.status).toBe(1);
		expect(await activeQuests(A)).toHaveLength(1);
		const after = await profileOf(A);
		expect((after?.gems ?? 0) - (before?.gems ?? 0)).toBe(100);
	});

	test("settleFullQuests: a dry run only counts, apply pays offline players once", async () => {
		const q = await quest({ points: 1500, reward: 5 });
		const open = await quest({ points: 1500 });
		const sim = await createSimServer(app);
		await joined(sim, A, B);
		await PlayerQuestModel.deleteMany({});
		const id = await hold(A, q, 4695);
		await hold(B, q, 1500);
		await hold(B, open, 1499);
		const before = await profileOf(A);

		const dry = await settleFullQuests(false);
		expect(dry).toMatchObject({ full: 2, paid: 0, players: 2 });
		expect((await PlayerQuestModel.findById(id).lean())?.status).toBe(0);

		// Two at once and one more: still one payment each.
		await Promise.all([settleFullQuests(true), settleFullQuests(true)]);
		expect(await settleFullQuests(true)).toMatchObject({ full: 0, paid: 0 });
		const after = await profileOf(A);
		expect((after?.gems ?? 0) - (before?.gems ?? 0)).toBe(100);
		expect(after?.stats?.questsCompleted).toBe(1);
		expect((await profileOf(B))?.stats?.questsCompleted).toBe(1);
		expect(await activeQuests(B)).toHaveLength(1);
	});
});

// One-time data step (titantf/titan#196): the first group contracts, two for a
// server, two for a team and two for a party. They count what the servers
// report already and pay like a daily contract of their difficulty. A marker in
// `data_migrations` makes a re-run a no-op, so what staff change or remove stays
// that way.
import {
	GameQuestDefModel,
	LawModuleModel,
	mongoose,
	QuestModel,
} from "@hype/db";
import { type GroupScope, QUESTS } from "@hype/game-contract";

export const GROUP_SEED_ID = "group-quests-196";

interface SeedQuest {
	code: string;
	description: string;
	goal: number;
	hard: boolean;
	id: string;
	scope: GroupScope;
}

/**
 * `id` is fixed, so two replicas that run this at once add one row. The goals
 * are a first guess from those of one player's daily contracts; staff can
 * change them in the editor of daily contracts.
 */
export const GROUP_SEED: readonly SeedQuest[] = [
	{
		code: "kill",
		description: "Eliminate Opponents",
		goal: 500,
		hard: false,
		id: "196000000000000000000001",
		scope: "server",
	},
	{
		code: "destroy_tank",
		description: "Destroy Tanks",
		goal: 30,
		hard: true,
		id: "196000000000000000000002",
		scope: "server",
	},
	{
		code: "damage",
		description: "Deal Damage to Opponents",
		goal: 100_000,
		hard: false,
		id: "196000000000000000000003",
		scope: "team",
	},
	{
		code: "capture_point",
		description: "Capture Control Points",
		goal: 40,
		hard: false,
		id: "196000000000000000000004",
		scope: "team",
	},
	{
		code: "kill",
		description: "Eliminate Opponents",
		goal: 100,
		hard: false,
		id: "196000000000000000000005",
		scope: "party",
	},
	{
		code: "damage_tank",
		description: "Deal Damage to Tanks",
		goal: 300_000,
		hard: true,
		id: "196000000000000000000006",
		scope: "party",
	},
];

interface Marker {
	_id: string;
	at: Date;
	changed: number;
}

const markers = () => mongoose.connection.collection<Marker>("data_migrations");

async function addQuest(
	{ code, description, goal, hard, id, scope }: SeedQuest,
	moduleIds: ReadonlyMap<string, unknown>,
	now: Date
): Promise<number> {
	const _id = new mongoose.Types.ObjectId(id);
	const lawModuleId = moduleIds.get(code);
	// The objective first, so a contract is never open without one.
	await GameQuestDefModel.updateOne(
		{ questId: _id },
		{
			$setOnInsert: {
				code,
				...(lawModuleId ? { lawModuleId } : {}),
				retired: false,
				type: "",
			},
		},
		{ upsert: true }
	);
	const { upsertedCount } = await QuestModel.updateOne(
		{ _id },
		{
			$setOnInsert: {
				description,
				editedAt: now,
				enabled: true,
				filter: null,
				plusOnly: false,
				points: goal,
				reward: hard ? QUESTS.hardReward : QUESTS.normalReward,
				scope,
			},
		},
		{ upsert: true }
	);
	return upsertedCount;
}

/** Adds them once. How many were added, or null when the step ran before. */
export async function seedGroupQuestsOnce(): Promise<{
	changed: number;
} | null> {
	if (await markers().findOne({ _id: GROUP_SEED_ID })) {
		return null;
	}
	const modules = await LawModuleModel.find(
		{ code: { $in: GROUP_SEED.map((quest) => quest.code) } },
		{ code: 1 }
	).lean();
	const moduleIds = new Map(modules.map((m) => [m.code, m._id]));
	const now = new Date();
	const added = await Promise.all(
		GROUP_SEED.map((quest) => addQuest(quest, moduleIds, now))
	);
	const changed = added.reduce((sum, n) => sum + n, 0);
	await markers().updateOne(
		{ _id: GROUP_SEED_ID },
		{ $setOnInsert: { at: now, changed } },
		{ upsert: true }
	);
	return { changed };
}

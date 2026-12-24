// One-time data step (titantf/titan#370): the first daily contracts only
// Titan+ members get. Each asks the same as a normal one and pays more
// (`QUESTS.plus`). They count what the servers report already. A marker in
// `data_migrations` makes a re-run a no-op, so what staff change or remove
// stays that way.
import {
	GameQuestDefModel,
	LawModuleModel,
	mongoose,
	QuestModel,
} from "@hype/db";
import { QUESTS } from "@hype/game-contract";

export const PLUS_DAILIES_ID = "plus-dailies-370";

/** `id` is fixed, so two replicas that run this at once add one row. */
export const PLUS_DAILIES = [
	{
		code: "kill",
		description: "Eliminate Opponents",
		goal: 20,
		hard: false,
		id: "370000000000000000000001",
	},
	{
		code: "kill",
		description: "Eliminate Opponents",
		goal: 40,
		hard: true,
		id: "370000000000000000000002",
	},
	{
		code: "damage",
		description: "Deal Damage to Opponents",
		goal: 5000,
		hard: false,
		id: "370000000000000000000003",
	},
	{
		code: "damage_tank",
		description: "Deal Damage to Tanks",
		goal: 100_000,
		hard: false,
		id: "370000000000000000000004",
	},
	{
		code: "destroy_tank",
		description: "Destroy Tanks",
		goal: 10,
		hard: false,
		id: "370000000000000000000005",
	},
	{
		code: "boss_damage",
		description: "Deal Damage to Bosses",
		goal: 50_000,
		hard: true,
		id: "370000000000000000000006",
	},
	{
		code: "kill_bomb_carrier",
		description: "Bomb Carrier Eliminations",
		goal: 20,
		hard: false,
		id: "370000000000000000000007",
	},
	{
		code: "capture_point",
		description: "Capture Control Points",
		goal: 7,
		hard: false,
		id: "370000000000000000000008",
	},
	{
		code: "heal",
		description: "Heal Teammates",
		goal: 20_000,
		hard: false,
		id: "370000000000000000000009",
	},
	{
		code: "extinguish",
		description: "Extinguish Teammates",
		goal: 20,
		hard: false,
		id: "37000000000000000000000a",
	},
	{
		code: "revive_player",
		description: "Revive Players",
		goal: 10,
		hard: false,
		id: "37000000000000000000000b",
	},
	{
		code: "teleport",
		description: "Teleport Teammates",
		goal: 30,
		hard: false,
		id: "37000000000000000000000c",
	},
	{
		code: "deploy_ubercharge",
		description: "Deploy Übercharges",
		goal: 30,
		hard: false,
		id: "37000000000000000000000d",
	},
] as const;

interface Marker {
	_id: string;
	at: Date;
	changed: number;
}

const markers = () => mongoose.connection.collection<Marker>("data_migrations");

/**
 * Adds the contracts once. How many were added, or null when the step ran
 * before. Every write only inserts; the objective goes in first, so a contract
 * is never in the pool without one.
 */
export async function seedPlusDailiesOnce(): Promise<{
	changed: number;
} | null> {
	if (await markers().findOne({ _id: PLUS_DAILIES_ID })) {
		return null;
	}
	const modules = await LawModuleModel.find(
		{ code: { $in: PLUS_DAILIES.map((d) => d.code) } },
		{ code: 1 }
	).lean();
	const moduleIds = new Map(modules.map((m) => [m.code, m._id]));
	const now = new Date();
	const added = await Promise.all(
		PLUS_DAILIES.map(async ({ code, description, goal, hard, id }) => {
			const _id = new mongoose.Types.ObjectId(id);
			const lawModuleId = moduleIds.get(code);
			await GameQuestDefModel.updateOne(
				{ questId: _id },
				{
					$setOnInsert: {
						code,
						...(lawModuleId && { lawModuleId }),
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
						plusOnly: true,
						points: goal,
						reward: hard ? QUESTS.hardReward : QUESTS.normalReward,
					},
				},
				{ upsert: true }
			);
			return upsertedCount;
		})
	);
	const changed = added.reduce((sum, n) => sum + n, 0);
	await markers().updateOne(
		{ _id: PLUS_DAILIES_ID },
		{ $setOnInsert: { at: now, changed } },
		{ upsert: true }
	);
	return { changed };
}

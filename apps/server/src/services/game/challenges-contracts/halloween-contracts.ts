// The Halloween jobs (#365): three board contracts tagged with the
// `halloween` event (Contract.event), so restock offers them only while the
// legacy calendar's Halloween is on (1 October to 7 November,
// @hype/game-contract `activeHolidays`) and their offers run out after it.
// Seeded once per database by the `seed-halloween-contracts` job; staff edit
// them in the admin console afterwards and the seed never overwrites an edit.
//
// Objectives are LAW codes the game plugins fire (include/titan/law/codes.inc):
// - `pickup_xpdrop`: an XP vial (potion) picked up off the floor
//   (titan-supply/floor.sp Hook_XpVialTouch);
// - `kill_skeleton`: TF2's `halloween_skeleton_killed` (titan-law/misc.sp)
//   and the seasonal skeleton horde (titan-seasonal/horde.sp); the map rule
//   keeps it to MvM, where the skeletons are robots;
// - `collect_soul`: TF2's `halloween_soul_collected`, counted by soul_count
//   (titan-law/misc.sp).
import {
	ContractModel,
	ContractTaskModel,
	GameContractMetaModel,
	GameContractRewardModel,
	LawModuleModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { taskFilter } from "../../progression/contract-templates";
import { LEGACY_REWARD_IDS } from "./rewards";

type Id = mongoose.Types.ObjectId;

/** `Contract.event` of the Halloween jobs (a `Holiday` of the legacy calendar). */
export const HALLOWEEN_EVENT = "halloween";

export interface HalloweenJobSeed {
	description: string;
	/** Stars on the card; 3 marks the hard job. */
	level: 1 | 2 | 3;
	name: string;
	rewards: { credits: number; xp: number };
	task: {
		description: string;
		goal: number;
		/** Legacy map rule, "" = any map. */
		map?: string;
		module: string;
		/** law_modules text when this database lacks the code. */
		moduleText: string;
	};
}

export const HALLOWEEN_AUTHOR = "Merasmus";

/** Restock: chance per slot (%), copies on the board, seconds an offer stays. */
export const HALLOWEEN_OFFER = {
	chance: 100,
	copies: 10,
	expireSeconds: 86_400,
} as const;

export const HALLOWEEN_JOBS: readonly HalloweenJobSeed[] = [
	{
		description:
			"Merasmus spilled his potion stash across the battlefield. Hard: bring every drop back.",
		level: 3,
		name: "Potion Hoarder",
		rewards: { credits: 10, xp: 5000 },
		task: {
			description: "Collect 50 XP potions",
			goal: 50,
			module: "pickup_xpdrop",
			moduleText: "Pick up an XP potion",
		},
	},
	{
		description: "The robots came back as skeletons. Put them down again.",
		level: 2,
		name: "Bone Breaker",
		rewards: { credits: 5, xp: 2500 },
		task: {
			description: "Destroy 40 robot skeletons in Mann vs. Machine",
			goal: 40,
			map: "*mvm_*",
			module: "kill_skeleton",
			moduleText: "Kill a skeleton",
		},
	},
	{
		description: "Every fallen foe leaves a soul behind. Merasmus wants them.",
		level: 2,
		name: "Soul Collector",
		rewards: { credits: 5, xp: 2500 },
		task: {
			description: "Collect 100 souls",
			goal: 100,
			module: "collect_soul",
			moduleText: "Collect Halloween souls",
		},
	},
];

export interface HalloweenSeedReport {
	created: string[];
	/** Contract ids of `created`, in the same order. */
	createdIds: Id[];
	existing: string[];
	/** Reward items this database lacks (nothing is written then). */
	missing: string[];
}

/** law_modules rows for the three codes, made when missing (a staff text stays). */
async function moduleIds(
	seeds: readonly HalloweenJobSeed[]
): Promise<Map<string, Id>> {
	await Promise.all(
		seeds.map((s) =>
			LawModuleModel.updateOne(
				{ code: s.task.module },
				{ $setOnInsert: { description: s.task.moduleText, special: "-" } },
				{ upsert: true }
			)
		)
	);
	const rows = await LawModuleModel.find(
		{ code: { $in: seeds.map((s) => s.task.module) } },
		{ code: 1 }
	).lean();
	return new Map(rows.map((m) => [String(m.code), m._id as Id]));
}

async function create(
	seed: HalloweenJobSeed,
	lawModuleId: Id,
	items: Map<number, Id>
): Promise<Id> {
	const input = {
		description: seed.task.description,
		gamemode: "",
		goal: seed.task.goal,
		lawModuleId: String(lawModuleId),
		map: seed.task.map ?? "",
		parameters: "",
	};
	const filter = taskFilter(input);
	const rewards: [number, number][] = [
		[LEGACY_REWARD_IDS.credits, seed.rewards.credits],
		[LEGACY_REWARD_IDS.xp, seed.rewards.xp],
	];
	return await withTransaction(async (session) => {
		const [contract] = await ContractModel.create(
			[
				{
					chance: HALLOWEEN_OFFER.chance,
					description: seed.description,
					enabled: true,
					event: HALLOWEEN_EVENT,
					expireSeconds: HALLOWEEN_OFFER.expireSeconds,
					maxQuantity: HALLOWEEN_OFFER.copies,
					name: seed.name,
				},
			],
			{ session }
		);
		if (!contract) {
			throw new Error(`seed ${seed.name}: contract insert failed`);
		}
		const contractId = contract._id;
		await GameContractMetaModel.create(
			[
				{
					author: HALLOWEEN_AUTHOR,
					category: "job",
					contractId,
					level: seed.level,
					minLevel: 0,
					scoreGoal: 0,
					timeLimitSeconds: 0,
				},
			],
			{ session }
		);
		await ContractTaskModel.create(
			[
				{
					contractId,
					data: { gamemode: "", map: input.map, parameters: "" },
					description: input.description,
					filter,
					goal: input.goal,
					lawModuleId,
					progress: 0,
				},
			],
			{ session }
		);
		await GameContractRewardModel.insertMany(
			rewards.map(([legacyId, quantity]) => ({
				contractId,
				itemId: items.get(legacyId),
				quantity,
			})),
			{ session }
		);
		return contractId;
	});
}

/** Creates every Halloween job that is missing (by name and event). */
export async function seedHalloweenJobs(
	seeds: readonly HalloweenJobSeed[] = HALLOWEEN_JOBS
): Promise<HalloweenSeedReport> {
	const report: HalloweenSeedReport = {
		created: [],
		createdIds: [],
		existing: [],
		missing: [],
	};
	const wanted = [LEGACY_REWARD_IDS.credits, LEGACY_REWARD_IDS.xp];
	const found = await StoreItemModel.find(
		{ legacyId: { $in: wanted } },
		{ legacyId: 1 }
	).lean();
	const items = new Map(found.map((i) => [Number(i.legacyId), i._id as Id]));
	report.missing = wanted
		.filter((id) => !items.has(id))
		.map((id) => `reward item ${id}`);
	if (report.missing.length > 0) {
		return report;
	}
	const modules = await moduleIds(seeds);
	for (const seed of seeds) {
		// biome-ignore lint/performance/noAwaitInLoops: three contracts, one transaction each, in board order
		const exists = await ContractModel.exists({
			event: HALLOWEEN_EVENT,
			name: seed.name,
		});
		if (exists) {
			report.existing.push(seed.name);
			continue;
		}
		const lawModuleId = modules.get(seed.task.module);
		if (!lawModuleId) {
			report.missing.push(`LAW module "${seed.task.module}"`);
			continue;
		}
		report.createdIds.push(await create(seed, lawModuleId, items));
		report.created.push(seed.name);
	}
	return report;
}

/** `data_migrations` marker of the Halloween jobs seed. */
export const HALLOWEEN_SEED_MIGRATION_ID = "halloween-jobs-365";

interface MigrationMarker {
	_id: string;
	at: Date;
	changed: number;
}

const markers = () =>
	mongoose.connection.collection<MigrationMarker>("data_migrations");

/**
 * The seed as a one-time data migration: a marker once every job exists, so
 * a job staff delete later is never written again. Null: already done.
 */
export async function seedHalloweenJobsOnce() {
	if (await markers().findOne({ _id: HALLOWEEN_SEED_MIGRATION_ID })) {
		return null;
	}
	const report = await seedHalloweenJobs();
	if (report.missing.length === 0) {
		await markers().updateOne(
			{ _id: HALLOWEEN_SEED_MIGRATION_ID },
			{ $setOnInsert: { at: new Date(), changed: report.created.length } },
			{ upsert: true }
		);
	}
	return report;
}

// Writes one job of the pool (#853, #1411): the contract, its game meta, task
// templates and rewards, all in one transaction. Shared by the pool seed
// (./seed.ts), the ended themes (services/challenges/theme-jobs.ts) and the
// contracts of the campaign (services/challenges/campaign-contracts.ts).
// A job written here never carries a season: the season's Flair reward counts
// only the contracts staff tag for it (services/challenges/season-contracts.ts).
import {
	ContractModel,
	ContractTaskModel,
	GameContractMetaModel,
	GameContractRewardModel,
	type mongoose,
	StoreItemModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import type { LawFilter } from "@hype/game-contract";

import { LEGACY_REWARD_IDS } from "../rewards";

type Id = mongoose.Types.ObjectId;

/** Who the job card names. */
const JOB_AUTHOR = "Titan Guild";
/** Copies on the board and how long an offer stays: a day, then others come. */
const JOB_OFFER = { copies: 10, seconds: 86_400 } as const;

export interface JobTask {
	description: string;
	filter: LawFilter;
	gamemode: string;
	goal: number;
	lawModuleId: Id;
	map: string;
	parameters: string;
	/** A Machine Attacks or 30 Waves goal it counts (`Challenge.stepKey`). */
	stepKey?: string;
}

export interface JobToWrite {
	/** Who the card names; the guild when left out. */
	author?: string;
	/** The campaign pack this contract stands for (#1627). */
	campaignSetId?: Id;
	description: string;
	/** Holiday the job is limited to (`Contract.event`). */
	event?: string;
	/** Stars on the card. */
	level: number;
	name: string;
	origin: "campaign" | "guild" | "pool" | "theme";
	rewards: { credits: number; xp: number };
	/** The challenge an ended theme's job was made from. */
	sourceChallengeId?: Id;
	tasks: readonly JobTask[];
	timeLimitSeconds: number;
}

/** The Credits and XP reward items; null when this database lacks one. */
export async function rewardItemIds(): Promise<{
	credits: Id;
	xp: Id;
} | null> {
	const rows = await StoreItemModel.find(
		{ legacyId: { $in: [LEGACY_REWARD_IDS.credits, LEGACY_REWARD_IDS.xp] } },
		{ legacyId: 1 }
	).lean();
	const ids = new Map(rows.map((i) => [Number(i.legacyId), i._id as Id]));
	const credits = ids.get(LEGACY_REWARD_IDS.credits);
	const xp = ids.get(LEGACY_REWARD_IDS.xp);
	return credits && xp ? { credits, xp } : null;
}

/** Writes the job, enabled; returns its contract id. */
export function writeJob(
	job: JobToWrite,
	items: { credits: Id; xp: Id }
): Promise<Id> {
	return withTransaction(async (session) => {
		const [contract] = await ContractModel.create(
			[
				{
					chance: 100,
					description: job.description,
					enabled: true,
					expireSeconds: JOB_OFFER.seconds,
					maxQuantity: JOB_OFFER.copies,
					name: job.name,
					origin: job.origin,
					...(job.campaignSetId ? { campaignSetId: job.campaignSetId } : {}),
					...(job.event ? { event: job.event } : {}),
					...(job.sourceChallengeId
						? { sourceChallengeId: job.sourceChallengeId }
						: {}),
				},
			],
			{ session }
		);
		if (!contract) {
			throw new Error(`job ${job.name}: contract insert failed`);
		}
		const contractId = contract._id;
		await GameContractMetaModel.create(
			[
				{
					author: job.author ?? JOB_AUTHOR,
					category: "job",
					contractId,
					level: job.level,
					minLevel: 0,
					scoreGoal: 0,
					timeLimitSeconds: job.timeLimitSeconds,
				},
			],
			{ session }
		);
		await ContractTaskModel.insertMany(
			job.tasks.map((t) => ({
				contractId,
				data: {
					gamemode: t.gamemode,
					map: t.map,
					parameters: t.parameters,
					...(t.stepKey ? { stepKey: t.stepKey } : {}),
				},
				description: t.description,
				filter: t.filter,
				goal: t.goal,
				lawModuleId: t.lawModuleId,
				progress: 0,
			})),
			{ session }
		);
		await GameContractRewardModel.insertMany(
			[
				{ contractId, itemId: items.credits, quantity: job.rewards.credits },
				{ contractId, itemId: items.xp, quantity: job.rewards.xp },
			],
			{ session }
		);
		return contractId;
	});
}

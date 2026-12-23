// Players who helped beat a Legend before its contract existed (#1715): the
// contract is marked finished and its title handed out, from the damage
// records. Run by hand (scripts/backfill-legend-titles.ts). Safe to repeat: a
// finished contract stays as it is and a held title is not given again.
import {
	ChallengeModel,
	LegendDamageModel,
	type mongoose,
	TitleGrantModel,
	UserChallengeModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";

import { bossesOf } from "../legends/read";
import { latestHunt } from "../legends/roster";
import { ensureGrant } from "../titles/grants";
import {
	ensureTitlePacks,
	legendStepKey,
	legendWornTitle,
} from "./title-packs";

type Id = mongoose.Types.ObjectId;

interface Helper {
	steamId: string;
	userId: Id;
}

interface Step {
	_id: Id;
	points: number;
	setId: Id;
}

export interface LegendCredit {
	/** Contracts already finished before this run. */
	finished: number;
	/** Helpers who held the title before this run. */
	held: number;
	/** Players with damage on the beaten Legend. */
	helpers: number;
	slot: number;
	/** Titles given; in a dry run, titles it would give. */
	titles: number;
}

/** Marks the contract finished; false when it was. */
async function finish(helper: Helper, step: Step, at: Date): Promise<boolean> {
	try {
		const done = await UserChallengeModel.updateOne(
			{
				challengeId: step._id,
				status: { $ne: "completed" },
				userId: helper.userId,
			},
			{
				$set: { completedAt: at, progress: step.points, status: "completed" },
				$setOnInsert: {
					receivedAt: at,
					setId: step.setId,
					steamId: helper.steamId,
				},
			},
			{ upsert: true }
		);
		return done.modifiedCount + done.upsertedCount > 0;
	} catch (error) {
		// The finished row is there: the insert half of the upsert met it.
		if (isDuplicateKeyError(error)) {
			return false;
		}
		throw error;
	}
}

const stepOf = (season: number, slot: number) =>
	ChallengeModel.findOne(
		{ stepKey: legendStepKey(season, slot) },
		{ points: 1, setId: 1 }
	).lean<Step>();

/**
 * Credits the helpers of every beaten Legend of the loaded roster. Without
 * `write` it only counts, and changes nothing.
 */
export async function creditLegendHelpers({
	now = new Date(),
	write,
}: {
	now?: Date;
	write: boolean;
}): Promise<LegendCredit[]> {
	const hunt = await latestHunt();
	if (!hunt) {
		return [];
	}
	if (write) {
		await ensureTitlePacks(now);
	}
	const beaten = (await bossesOf(hunt._id)).filter((boss) => boss.beatenAt);
	const out: LegendCredit[] = [];
	for (const boss of beaten) {
		const { key } = legendWornTitle(hunt.season, boss);
		// biome-ignore lint/performance/noAwaitInLoops: seven Legends at most, one after the other keeps the load small
		const helpers = await LegendDamageModel.find(
			{ bossId: boss._id, damage: { $gt: 0 }, userId: { $type: "objectId" } },
			{ _id: 0, steamId: 1, userId: 1 }
		).lean<Helper[]>();
		const step = await stepOf(hunt.season, boss.slot);
		const ids = helpers.map((helper) => helper.userId);
		const [finished, held] = await Promise.all([
			step
				? UserChallengeModel.countDocuments({
						challengeId: step._id,
						status: "completed",
						userId: { $in: ids },
					})
				: 0,
			TitleGrantModel.countDocuments({
				key,
				removedAt: { $type: "null" },
				userId: { $in: ids },
			}),
		]);
		const row: LegendCredit = {
			finished,
			held,
			helpers: helpers.length,
			slot: boss.slot,
			titles: write ? 0 : helpers.length - held,
		};
		out.push(row);
		if (!write) {
			continue;
		}
		if (!step) {
			throw new Error(`Legend ${boss.slot} has no contract yet`);
		}
		for (const helper of helpers) {
			// biome-ignore lint/performance/noAwaitInLoops: one player at a time, contract before title, so a stopped run can go on
			await finish(helper, step, boss.beatenAt ?? now);
			const grant = await ensureGrant({
				key,
				source: "backfill",
				userId: helper.userId,
			});
			if (grant.status === "missing") {
				throw new Error(`The title item ${key} is missing`);
			}
			row.titles += grant.status === "granted" ? 1 : 0;
		}
	}
	return out;
}

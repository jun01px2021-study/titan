// Pays the Overtime rewards that are written as "pending" (#1970): each in a
// transaction of its own, claimed from "pending" to "paid" with its chests and
// its notification, so a second run pays nothing more.
import { overtimeStageText } from "@hype/contracts/community-overtime";
import { type ItemSource, sourceGroup } from "@hype/contracts/item-source";
import type { SeasonChestTier } from "@hype/contracts/season-rewards";
import { CommunityOvertimeRewardModel, type mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { type FoundRef, itemRefs, recordFound } from "../inventory/found";
import { grantItems } from "../inventory/items";

import { type ChestItems, chestItems } from "./community-chests";
import type { OvertimeWeek } from "./community-overtime-view";

type Id = mongoose.Types.ObjectId;

interface RewardRow {
	_id: Id;
	chests: { count: number; tier: SeasonChestTier }[];
	stage: number;
	steamId: string;
	userId: Id;
}

/** What the reward window, the notification and the item say it is from. */
export const overtimeSource = (week: number, stage: number): ItemSource => ({
	kind: "community-overtime",
	numbers: [week, stage],
});

/** Pay one row. False when another run paid it first. */
async function payRow(
	row: RewardRow,
	week: OvertimeWeek,
	items: ChestItems,
	now: Date
): Promise<boolean> {
	const { stage, steamId, userId } = row;
	const id = String(row._id);
	return await withTransaction(async (session) => {
		const claimed = await CommunityOvertimeRewardModel.updateOne(
			{ _id: row._id, status: "pending" },
			{ $set: { paidAt: now, status: "paid" } },
			{ session }
		);
		if (claimed.modifiedCount === 0) {
			return false;
		}
		const refs: FoundRef[] = [];
		const earned = overtimeSource(week.week, stage);
		for (const chest of row.chests) {
			const itemId = items.get(chest.tier);
			if (!itemId) {
				throw new Error(`No item for a ${chest.tier} chest`);
			}
			// biome-ignore lint/performance/noAwaitInLoops: one transaction, one write at a time
			const ids = await grantItems(
				{ steamId, userId },
				itemId,
				chest.count,
				session,
				{
					cause: {
						activity: earned.kind,
						earned,
						origin: "reward",
						ref: { id, type: "CommunityOvertimeReward" },
					},
				}
			);
			refs.push(...itemRefs(ids, itemId));
		}
		await recordFound(
			{
				earned,
				method: "reward",
				notice: () => ({
					href: "/contracts/community",
					message: `Overtime stage ${stage} of the community goal of week ${week.week} is reached, and you helped. Your reward: ${overtimeStageText(row)}.`,
					payload: { stage, week: week.week, weekId: String(week._id) },
					title: sourceGroup(earned),
					type: "challenges.community.reward",
				}),
				recipients: [{ refs, steamId, userId }],
			},
			session,
			now
		);
		return true;
	});
}

/** Pay every pending row of a week; one that fails does not stop the others. */
export async function payRows(
	week: OvertimeWeek,
	now: Date,
	signal?: AbortSignal
): Promise<number> {
	const rows = await CommunityOvertimeRewardModel.find({
		status: "pending",
		weekId: week._id,
	})
		.sort({ stage: 1 })
		.lean<RewardRow[]>()
		.exec();
	if (rows.length === 0) {
		return 0;
	}
	const items = await chestItems(
		rows.map(({ chests }) => ({ chests, gems: 0 }))
	);
	const errors: unknown[] = [];
	let paid = 0;
	for (const row of rows) {
		if (signal?.aborted) {
			break;
		}
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one player, one transaction
			if (await payRow(row, week, items, now)) {
				paid += 1;
			}
		} catch (error) {
			errors.push(error);
		}
	}
	if (errors.length > 0) {
		throw new AggregateError(
			errors,
			`Community week ${week.week}: ${errors.length} Overtime rewards not paid`
		);
	}
	return paid;
}

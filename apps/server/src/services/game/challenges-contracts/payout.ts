// Paying the rewards of a finished challenge or pack: from the reward kernel,
// or out of the items a host gave for their event campaign (#1496,
// services/item-rewards/campaign.ts). A pot that has run out pays nothing,
// never a part of a share, and the player is told.
//
// A season look (Santa Hat 2026, #1628) is owned once: a player who has it
// gets no second copy, whatever campaign pays it.
import { findFlairItem } from "@hype/contracts/flair-catalog";
import { siteItemOfLegacyId } from "@hype/contracts/site-items";
import { FlairUnlockModel, type mongoose } from "@hype/db";

import { logEvent } from "../../../lib/request-log";
import { notify } from "../../core/notifications";
import { ownsFlair } from "../../flair/ownership";
import type { HoldRef } from "../../inventory/holds";
import { itemiseEarnedFlair } from "../../inventory/site-unlocks";
import { payFromPot } from "../../item-rewards/pot";
import { shareFlair } from "../../social/moment-events-site";
import type { EventCtx } from "../core/registry";
import {
	grantResolved,
	type NoticeReward,
	noticeReward,
	type ResolvedReward,
	type RewardRow,
	resolveRewards,
} from "./rewards";

type Id = mongoose.Types.ObjectId;

const XP_REASON = "challenge";

export interface PayoutHow {
	/** What was finished, for the message that nothing was left. */
	name: string;
	/** The items the host gave; null: the rewards are from titan.tf. */
	pot: HoldRef | null;
	reason: string;
}

interface Player {
	steamId: string | null;
	userId: Id;
}

/** The season look a reward is, if it is one. */
function seasonLook({ item }: ResolvedReward): string | null {
	const { legacyId } = item;
	const look = siteItemOfLegacyId(
		typeof legacyId === "number" ? legacyId : null
	);
	return look?.source === "flair" && findFlairItem(look.id)?.season
		? look.id
		: null;
}

/** A season look into the inventory; false when the player already has it. */
async function giveSeasonLook(
	ctx: EventCtx,
	{ steamId, userId }: Player,
	itemId: string
): Promise<boolean> {
	const { session } = ctx;
	if (!steamId || (await ownsFlair(steamId, itemId, session))) {
		return false;
	}
	const unlock = await FlairUnlockModel.updateOne(
		{ itemId, steamId },
		{ $setOnInsert: { createdAt: ctx.occurredAt, source: "contract" } },
		{ session, upsert: true }
	);
	if (unlock.upsertedCount === 0) {
		return false;
	}
	await itemiseEarnedFlair({ steamId, userId }, itemId, session);
	await shareFlair(userId, itemId, { session });
	ctx.touch(steamId, "inventory");
	return true;
}

/** The rewards titan.tf gives; returns the ones the player got. */
async function payFromSite(
	ctx: EventCtx,
	player: Player,
	rewards: readonly ResolvedReward[],
	reason: string
): Promise<ResolvedReward[]> {
	const looks = new Set<ResolvedReward>();
	for (const reward of rewards) {
		const look = seasonLook(reward);
		// biome-ignore lint/performance/noAwaitInLoops: one look at a time, inside the completion's transaction
		if (look && (await giveSeasonLook(ctx, player, look))) {
			looks.add(reward);
		}
	}
	const { skipped } = await grantResolved(
		ctx,
		player.userId,
		rewards.filter((r) => !seasonLook(r)),
		{ reason, xpReason: XP_REASON }
	);
	return rewards.filter((r) =>
		seasonLook(r) ? looks.has(r) : !skipped.includes(r.view.label)
	);
}

/** Pay `rows` to one player; returns the rewards they got, for the notice. */
export async function payRewards(
	ctx: EventCtx,
	player: Player,
	rows: readonly RewardRow[],
	{ name, pot, reason }: PayoutHow
): Promise<NoticeReward[]> {
	const rewards = await resolveRewards(rows, ctx.session);
	if (!pot) {
		const paid = await payFromSite(ctx, player, rewards, reason);
		return paid.map(noticeReward);
	}
	if (rows.length === 0) {
		return [];
	}
	const copies = await payFromPot(pot, rows, player, ctx.session);
	if (copies === null) {
		await notify(
			{
				message: `You finished "${name}", but none of its reward items are left.`,
				recipientId: player.userId,
				title: "No reward items left",
				type: "event.items_gone",
			},
			ctx.session
		);
		return [];
	}
	if (player.steamId) {
		ctx.touch(player.steamId, "inventory");
	}
	ctx.audit({ eventCampaignPaidItems: copies });
	ctx.afterCommit(() =>
		logEvent("info", {
			action: "event_campaigns.items_paid",
			campaign: { copies, pot: String(pot.refId), type: pot.refType },
		})
	);
	return rewards.map(noticeReward);
}

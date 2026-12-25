// Paying the rewards of a finished challenge or pack: from the reward kernel,
// or out of the items a host gave for their event campaign (#1496,
// services/item-rewards/campaign.ts). A pot that has run out pays nothing,
// never a part of a share, and the player is told.
//
// A look of a season (Santa Hat 2026, #1628) or of an event (the caps of
// Smissmas Sleigh Run, #2046) is owned once: a player who has it gets no
// second copy, whatever campaign pays it. So is a title with a key
// (#1715): the title grants give it, one per player, and a retried payout
// finds it held.
import { findFlairItem } from "@hype/contracts/flair-catalog";
import type { ItemSource } from "@hype/contracts/item-source";
import { siteItemOfLegacyId } from "@hype/contracts/site-items";
import { isTitleKey } from "@hype/contracts/title-keys";
import { FlairUnlockModel, type mongoose } from "@hype/db";

import { logEvent } from "../../../lib/request-log";
import { notify } from "../../core/notifications";
import { ownsFlair } from "../../flair/ownership";
import type { HoldRef } from "../../inventory/holds";
import { itemiseEarnedFlair } from "../../inventory/site-unlocks";
import { payFromPot } from "../../item-rewards/pot";
import { shareFlair } from "../../social/moment-events-site";
import { ensureGrant } from "../../titles/grants";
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
	/** The finished challenge or pack: every item paid says so (#1963). */
	earned: ItemSource;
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

/** The look of a season or an event a reward is, if it is one. */
function seasonLook({ item }: ResolvedReward): string | null {
	const { legacyId } = item;
	const look = siteItemOfLegacyId(
		typeof legacyId === "number" ? legacyId : null
	);
	const flair = look?.source === "flair" ? findFlairItem(look.id) : undefined;
	return flair?.season || flair?.event ? flair.id : null;
}

/** A season look into the inventory; false when the player already has it. */
async function giveSeasonLook(
	ctx: EventCtx,
	{ steamId, userId }: Player,
	itemId: string,
	earned: ItemSource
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
	await itemiseEarnedFlair({ steamId, userId }, itemId, session, earned);
	await shareFlair(userId, itemId, { session });
	ctx.touch(steamId, "inventory");
	return true;
}

/** A title with a key; false when the player already holds it. */
async function giveTitle(
	ctx: EventCtx,
	{ steamId, userId }: Player,
	key: string
): Promise<boolean> {
	const grant = await ensureGrant({
		key,
		session: ctx.session,
		source: "contract",
		userId,
	});
	if (grant.status !== "granted") {
		return false;
	}
	if (steamId) {
		ctx.touch(steamId, "inventory");
	}
	return true;
}

/** Gives a reward a player owns once; null when it is any other reward. */
async function giveOnce(
	ctx: EventCtx,
	player: Player,
	reward: ResolvedReward,
	earned: ItemSource
): Promise<boolean | null> {
	const look = seasonLook(reward);
	if (look) {
		return await giveSeasonLook(ctx, player, look, earned);
	}
	const { titleKey } = reward.item;
	return titleKey && isTitleKey(titleKey)
		? await giveTitle(ctx, player, titleKey)
		: null;
}

/** The rewards titan.tf gives; returns the ones the player got. */
async function payFromSite(
	ctx: EventCtx,
	player: Player,
	rewards: readonly ResolvedReward[],
	{ earned, reason }: Pick<PayoutHow, "earned" | "reason">
): Promise<ResolvedReward[]> {
	const once = new Map<ResolvedReward, boolean>();
	for (const reward of rewards) {
		// biome-ignore lint/performance/noAwaitInLoops: one reward at a time, inside the completion's transaction
		const got = await giveOnce(ctx, player, reward, earned);
		if (got !== null) {
			once.set(reward, got);
		}
	}
	const { skipped } = await grantResolved(
		ctx,
		player.userId,
		rewards.filter((r) => !once.has(r)),
		{ earned, reason, xpReason: XP_REASON }
	);
	return rewards.filter((r) => once.get(r) ?? !skipped.includes(r.view.label));
}

/** Pay `rows` to one player; returns the rewards they got, for the notice. */
export async function payRewards(
	ctx: EventCtx,
	player: Player,
	rows: readonly RewardRow[],
	{ earned, name, pot, reason }: PayoutHow
): Promise<NoticeReward[]> {
	const rewards = await resolveRewards(rows, ctx.session);
	if (!pot) {
		const paid = await payFromSite(ctx, player, rewards, {
			earned,
			reason,
		});
		return paid.map(noticeReward);
	}
	if (rows.length === 0) {
		return [];
	}
	const copies = await payFromPot(pot, rows, player, ctx.session, earned);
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

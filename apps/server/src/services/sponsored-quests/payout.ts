// A player finished a sponsored quest: pay them from the held credits, once,
// in the transaction that completes their copy. Called by
// game/quests-law/quest-complete.ts.
import {
	type mongoose,
	SponsoredQuestModel,
	SponsoredQuestPayoutModel,
} from "@hype/db";

import type { EventCtx } from "../game/core/registry";
import { transferBlocked } from "../market/transfer-guard";
import { closeDailyContract } from "./daily-row";
import { payFromHeld, type SponsoredQuestDoc } from "./money";
import { notifySponsoredQuest } from "./notify";
import type { QuestSponsorRow } from "./offers";
import { runBy, sponsorOf } from "./sponsors";

type Id = mongoose.Types.ObjectId;

interface Player {
	steamId: string;
	userId: Id;
}

/** Why this copy is not paid, or null. */
async function refusalOf(
	ctx: EventCtx,
	quest: SponsoredQuestDoc,
	player: Player
): Promise<string | null> {
	const { session } = ctx;
	if ((await runBy([quest], player, session)).size > 0) {
		return "own_quest";
	}
	const [blocked] = await transferBlocked([player], ctx.receivedAt, session);
	if (blocked) {
		return "blocked";
	}
	const paid = await SponsoredQuestPayoutModel.exists({
		sponsoredQuestId: quest._id,
		userId: player.userId,
	}).session(session);
	return paid ? "paid_before" : null;
}

/** The last credits are paid: nothing more to give, nothing to give back. */
async function closeUsedUp(
	ctx: EventCtx,
	quest: SponsoredQuestDoc
): Promise<void> {
	const now = ctx.receivedAt;
	const wasLive = quest.status === "live";
	await SponsoredQuestModel.updateOne(
		{ _id: quest._id },
		{
			$set: {
				settledAt: now,
				...(wasLive && { closedAt: now, status: "ended" as const }),
			},
		},
		{ session: ctx.session }
	);
	await closeDailyContract(quest.questId, now, ctx.session);
	await notifySponsoredQuest(
		quest.userId,
		quest,
		{
			kind: "ended",
			paid: quest.completions,
			refundCents: quest.refundedCents,
		},
		ctx.session
	);
}

/**
 * Pays the player. False: they get nothing for it (it was taken down, they run
 * the sponsored server, or they are banned from trading), and the caller
 * closes their copy so its credits go back to the sponsor.
 */
export async function paySponsored(
	ctx: EventCtx,
	player: Player,
	playerQuestId: Id,
	sponsor: QuestSponsorRow
): Promise<boolean> {
	const { session } = ctx;
	const quest = await SponsoredQuestModel.findById(sponsor.sponsoredId, null, {
		session,
	}).lean<SponsoredQuestDoc>();
	const refusal = quest ? await refusalOf(ctx, quest, player) : "missing";
	const paid =
		quest && !refusal
			? await payFromHeld(quest._id, player.userId, quest.rewardCents, session)
			: null;
	if (!(quest && paid)) {
		ctx.audit({ sponsoredQuestUnpaid: refusal ?? "nothing_held" });
		return false;
	}
	const cents = quest.rewardCents;
	await SponsoredQuestPayoutModel.create(
		[
			{
				cents,
				paidAt: ctx.receivedAt,
				playerQuestId,
				sponsoredQuestId: quest._id,
				sponsorId: quest.userId,
				steamId: player.steamId,
				userId: player.userId,
			},
		],
		{ session }
	);
	ctx.budget("p2pTransfersCents", cents);
	ctx.hot(player.steamId, "wallet.credits", paid.credits);
	ctx.audit({
		sponsoredQuestId: String(quest._id),
		sponsoredQuestPaidCents: cents,
	});
	await notifySponsoredQuest(
		player.userId,
		quest,
		{ cents, kind: "paid", sponsor: sponsorOf(quest).name },
		session
	);
	if (paid.quest.escrowCents === 0) {
		await closeUsedUp(ctx, paid.quest);
	}
	return true;
}

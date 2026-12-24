// The present perk of a worn pet (#1608): now and then it brings one trading
// card, at most once a UTC day. Each minute played with it is one chance, 1 %
// at the very most, so a present takes hours of play, not a click.
//
// A trading card because the play timer already drops them for playing: no new
// kind of reward, no credits, and never an egg or food.
import { GamePlayerStateModel } from "@hype/db";
import { randomInt } from "@hype/db/lib/fair";

import { notify } from "../../core/notifications";
import type { EventCtx } from "../core/registry";
import type { ObjectId } from "../core/types";
import { utcDayKey } from "./clock";
import { rollTimerCard } from "./loot-rolls";

/** Reason of the grant: item history, drops feed. */
const PET_PRESENT_REASON = "petPresent";

/** The perk is in tenths of a percent, and a minute has a tenth of it as its chance. */
const CHANCES = 10_000;

/** Is there a present in `minutes` of play? */
export const bringsPresent = (
	tenths: number,
	minutes: number,
	roll = randomInt
): boolean => tenths > 0 && minutes > 0 && roll(0, CHANCES) < tenths * minutes;

/** Take today's one present; false when it was given already. */
async function claimToday(ctx: EventCtx, steamId: string): Promise<boolean> {
	const day = utcDayKey(ctx.receivedAt);
	const claimed = await GamePlayerStateModel.updateOne(
		{ "accrual.petPresentDay": { $ne: day }, steamId },
		{ $set: { "accrual.petPresentDay": day } },
		{ session: ctx.session }
	);
	return claimed.modifiedCount === 1;
}

/** Give the present these minutes brought, if any. The caller checked AFK. */
export async function petPresent(
	ctx: EventCtx,
	player: { petId: ObjectId; steamId: string; userId: ObjectId },
	chance: { minutes: number; tenths: number },
	roll = randomInt
): Promise<boolean> {
	// A present is an item of value: only for play our own servers report.
	if (
		ctx.server.trust !== "official" ||
		!bringsPresent(chance.tenths, chance.minutes, roll)
	) {
		return false;
	}
	const card = await rollTimerCard(ctx);
	if (!(card && (await claimToday(ctx, player.steamId)))) {
		return false;
	}
	await ctx.rewards.grant(
		player.userId,
		[{ itemRef: String(card._id), kind: "item", qty: 1 }],
		{ reason: PET_PRESENT_REASON }
	);
	await notify(
		{
			category: "activity",
			href: "/inventory",
			message: `Your pet found a trading card for you: ${card.name}. It is in your inventory.`,
			payload: { petId: String(player.petId) },
			push: false,
			recipientId: player.userId,
			title: "Your pet brought you a present",
			type: "pet.present",
		},
		ctx.session
	);
	ctx.audit({ petPresent: String(card._id) });
	return true;
}

// The basket: sell catches for credits and a little XP, or throw them back.
// One transaction takes them out, raises the weekly cap every arcade game
// shares, writes the wallet line and the row it points at.
//
// Paid once: a repeated request gets the stored answer (lib/idempotency.ts),
// and of two different requests for the same catch the second does not find it
// in the basket any more.
import { FARM_RULES } from "@hype/contracts/farm-catalog";
import type {
	FishingReleaseResult,
	FishingSellResult,
} from "@hype/contracts/fishing";
import { sellable } from "@hype/contracts/fishing-rules";
import { FishingSaleModel } from "@hype/db";
import { applyDeltas } from "@hype/db/lib/wallet";

import { grantArcadePlay } from "../arcade/play-reward";
import { claimWeeklyCredits, paidThisWeek } from "../farm/weekly-pay";
import { FISHING_ERRORS } from "./errors";
import {
	type BasketItem,
	type FishingOptions,
	fishingState,
	fishingTx,
	saveAngler,
} from "./store";

/** The catches `ids` names, all of them without; every one must be there. */
function named(basket: BasketItem[], ids?: readonly string[]): BasketItem[] {
	const wanted = new Set(ids);
	const found = ids
		? basket.filter(({ _id }) => wanted.has(_id.toHexString()))
		: basket;
	if (found.length === 0 || (ids && found.length !== wanted.size)) {
		throw FISHING_ERRORS.empty();
	}
	return found;
}

const without = (basket: BasketItem[], gone: readonly BasketItem[]) =>
	basket.filter((item) => !gone.includes(item));

/**
 * Sells catches (ledger reason `fishing.sell`). Near the weekly cap it sells
 * only the ones the cap still pays in full; the rest stay in the basket.
 */
export const sellCatches = (
	userId: string,
	ids?: readonly string[],
	options: FishingOptions = {}
): Promise<FishingSellResult> =>
	fishingTx(userId, options, async (ctx, angler) => {
		const { now, session } = ctx;
		const left =
			FARM_RULES.weeklyCapCents -
			(await paidThisWeek(ctx.userId, now, session));
		const offer = named(angler.basket, ids).map((item) => ({
			cents: item.cents,
			id: item._id.toHexString(),
			item,
		}));
		const fits = sellable(offer, left);
		const sold = fits.items.map(({ item }) => item);
		if (sold.length === 0) {
			throw FISHING_ERRORS.weekFull();
		}
		const after = await saveAngler(
			angler,
			{ basket: without(angler.basket, sold) },
			session
		);
		const claimed = await claimWeeklyCredits(
			ctx.userId,
			fits.cents,
			now,
			session
		);
		if (claimed !== fits.cents) {
			throw FISHING_ERRORS.busy();
		}
		const [row] = await FishingSaleModel.create(
			[{ creditsCents: fits.cents, items: sold, userId: ctx.userId }],
			{ session }
		);
		if (!row) {
			throw FISHING_ERRORS.busy();
		}
		const ref = { id: row._id, type: "FishingSale" };
		await applyDeltas(
			ctx.userId,
			{ credits: fits.cents },
			{ meta: { count: sold.length }, reason: "fishing.sell", ref, session }
		);
		const play = await grantArcadePlay(
			ctx.userId,
			{ action: "sell", game: "fishing", ref, units: sold.length },
			{ now, session }
		);
		return {
			count: sold.length,
			creditsCents: fits.cents,
			play,
			state: await fishingState(after, now, session),
		};
	});

/** Throws catches back. The book keeps what was landed. */
export const releaseCatches = (
	userId: string,
	ids?: readonly string[],
	options: FishingOptions = {}
): Promise<FishingReleaseResult> =>
	fishingTx(userId, options, async ({ now, session }, angler) => {
		const gone = named(angler.basket, ids);
		const after = await saveAngler(
			angler,
			{ basket: without(angler.basket, gone) },
			session
		);
		return {
			count: gone.length,
			state: await fishingState(after, now, session),
		};
	});

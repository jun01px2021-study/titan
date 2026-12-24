// The auto-bump switch of a TF2 listing and the trader's use of the listing
// limit (#1368). The job that bumps both kinds of the Outpost is
// services/market/outpost-auto-bump.ts.
import type { ListingUsage } from "@hype/contracts/tf2-trading/listing";
import { type Tf2ListingDoc, Tf2ListingModel } from "@hype/db";

import { outpostPlan } from "../../../core/outpost-plan";
import { closedError, Tf2TradingError } from "../errors";
import {
	asFilter,
	assertLive,
	countLive,
	LIVE_FILTER,
} from "../posts/post-store";

/** Switches it on (Titan+ only) or off (always) on a listing of the caller. */
export async function setListingAutoBump(
	listing: Tf2ListingDoc,
	on: boolean,
	now: Date
): Promise<Tf2ListingDoc> {
	assertLive(listing);
	if (on && !(await outpostPlan(listing.ownerId, now)).plus) {
		throw new Tf2TradingError(
			403,
			"PLUS_REQUIRED",
			"Auto-bump is a Titan+ perk"
		);
	}
	const updated = await Tf2ListingModel.findOneAndUpdate(
		asFilter<Tf2ListingDoc>({
			_id: listing._id,
			ownerId: listing.ownerId,
			status: LIVE_FILTER,
		}),
		on ? { $set: { autoBump: true } } : { $unset: { autoBump: 1 } },
		// updatedAt tells the listings sweep that the trade itself changed.
		{ returnDocument: "after", timestamps: false }
	).lean<Tf2ListingDoc>();
	if (!updated) {
		throw closedError("listing");
	}
	return updated;
}

/** The trader's live listings against the most they can have. */
export async function listingUsage(
	ownerId: string,
	now: Date
): Promise<ListingUsage> {
	const [{ maxOpen, plus }, open] = await Promise.all([
		outpostPlan(ownerId, now),
		countLive("listing", ownerId),
	]);
	return { maxOpen, open, plus };
}

// A new trade of TF2 items in the activity feed (#1369). It comes after the
// trade is on the board and never fails it; the post reads the trade itself
// when it loads (../../../social/post-trades.ts).
import type { Tf2ListingDoc } from "@hype/db";

import { logEvent } from "../../../../lib/request-log";
import { shareThings } from "../../../social/moment-events-site";

export async function shareListing({
	_id,
	haves,
	ownerId,
}: Pick<Tf2ListingDoc, "_id" | "haves" | "ownerId">): Promise<void> {
	const id = String(_id);
	try {
		await shareThings(
			"trade_posted",
			ownerId,
			haves.map(({ name }) => ({ id, name, tf2: true }))
		);
	} catch (error) {
		logEvent("error", { action: "tf2.trade_feed", listing: id }, error);
	}
}

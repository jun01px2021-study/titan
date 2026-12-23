// A trade post in the activity feed (#755): put up, and traded. It names what
// was on offer. A wrapped present (#1351) stays a present: what is inside is
// between the two players.
import { PRESENT_NAME } from "@hype/contracts/gift-wrap";

import { storeCatalog } from "../inventory/catalog-cache";
import { shareThings } from "../social/moment-events-site";
import type { Session } from "./common";
import { hiddenPresents } from "./present-items";
import type { PostLean } from "./trade-post-views";

type Offered = Pick<
	PostLean,
	"_id" | "has" | "hasCredits" | "hasGems" | "userId"
>;

/** The names of what a post offers: its items, else credits or gems. */
async function offeredNames({
	has,
	hasCredits,
}: Offered): Promise<readonly string[]> {
	if (has.length === 0) {
		return [hasCredits > 0 ? "Credits" : "Gems"];
	}
	const [catalog, presents] = await Promise.all([
		storeCatalog(has.map(({ itemId }) => String(itemId))),
		hiddenPresents(
			has.map(({ inventoryItemId }) => inventoryItemId),
			null
		),
	]);
	return has.map(({ inventoryItemId, itemId }) =>
		presents.has(String(inventoryItemId))
			? PRESENT_NAME
			: (catalog.get(String(itemId))?.name ?? "")
	);
}

export async function shareTradePost(
	kind: "trade_posted" | "trade_sold",
	post: Offered,
	session: Session
): Promise<void> {
	const id = String(post._id);
	const names = await offeredNames(post);
	await shareThings(
		kind,
		post.userId,
		names.map((name) => ({ id, name })),
		{ session }
	);
}

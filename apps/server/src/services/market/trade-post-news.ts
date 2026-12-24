// A trade post in the activity feed (#755): put up, and traded. It names what
// was on offer, and which items those are, so that the post shows them as
// tiles (#840). A wrapped present (#1351) stays a present: what is inside is
// between the two players.
import { PRESENT_NAME } from "@hype/contracts/gift-wrap";
import { InventoryItemModel } from "@hype/db";

import { storeCatalog } from "../inventory/catalog-cache";
import { itemRefOf } from "../social/held-items";
import { shareThings } from "../social/moment-events-site";
import type { NamedThing } from "../social/system-posts";
import type { Session } from "./common";
import type { PostLean } from "./trade-post-views";

type Offered = Pick<
	PostLean,
	"_id" | "has" | "hasCredits" | "hasGems" | "userId"
>;

/** What a post offers: its items, else credits or gems. */
async function offeredThings(
	{ has, hasCredits }: Offered,
	session: Session
): Promise<readonly NamedThing[]> {
	if (has.length === 0) {
		return [{ name: hasCredits > 0 ? "Credits" : "Gems" }];
	}
	const catalog = await storeCatalog(has.map(({ itemId }) => String(itemId)));
	const copies = await InventoryItemModel.find(
		{ _id: { $in: has.map(({ inventoryItemId }) => inventoryItemId) } },
		{ serial: 1, shiny: 1, unusual: 1, wrap: 1 },
		{ session }
	).lean();
	const copyOf = new Map(copies.map((copy) => [String(copy._id), copy]));
	return has.map(({ inventoryItemId, itemId }) => {
		const copy = copyOf.get(String(inventoryItemId));
		return {
			...itemRefOf({
				itemId,
				serial: copy?.serial,
				shiny: copy?.shiny,
				unusual: copy?.unusual,
				wrap: copy?.wrap,
			}),
			name: copy?.wrap
				? PRESENT_NAME
				: (catalog.get(String(itemId))?.name ?? ""),
		};
	});
}

export async function shareTradePost(
	kind: "trade_posted" | "trade_sold",
	post: Offered,
	session: Session
): Promise<void> {
	const id = String(post._id);
	const things = await offeredThings(post, session);
	await shareThings(
		kind,
		post.userId,
		things.map((thing) => ({ ...thing, id })),
		{ session }
	);
}

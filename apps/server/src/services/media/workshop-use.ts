// A player's picture inside a Workshop look (#1630): an accepted nameplate or
// avatar frame shows its maker's upload to everyone who holds a copy. Like the
// sound file of a Workshop item, the picture stays with the item: its maker
// cannot take it away, also not by deleting their account. Staff still can,
// and then it is gone everywhere, because every copy draws the same file.
import { madePrefix } from "@hype/contracts/flair-piece-id";
import { siteItemFunction } from "@hype/contracts/site-items";
import { StoreItemModel, WorkshopSubmissionModel } from "@hype/db";

/** The kinds that can hold a picture; a name style has none. */
const PICTURE_KINDS = ["frame", "nameplate"] as const;

/**
 * Does an accepted look, or one that staff can still accept, show the upload
 * `id` (32 hex digits)? The look's whole design is in the item's function.
 */
export async function shownInWorkshop(id: string): Promise<boolean> {
	const looks = PICTURE_KINDS.map(
		(kind) =>
			new RegExp(
				`^${siteItemFunction({ id: madePrefix(kind), source: "flair" })}.*${id}`
			)
	);
	const [item, sent] = await Promise.all([
		StoreItemModel.exists({ $or: looks.map((look) => ({ function: look })) }),
		WorkshopSubmissionModel.exists({
			$or: looks.map((look) => ({ itemFunction: look })),
			deleted: { $ne: true },
			// A closed one can no longer become an item.
			result: { $nin: ["closed", "closed_mod"] },
			type: "Item",
		}),
	]);
	return Boolean(item ?? sent);
}

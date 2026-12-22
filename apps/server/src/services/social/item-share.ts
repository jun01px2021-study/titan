// Who may share one exact copy (#1429): a post, comment or forum text that
// names a copy (`/item/<serial>`) is refused when the copy is in somebody
// else's private inventory, or is a present that is still wrapped.
import { readItemMentions } from "@hype/contracts/item-mentions";

import { copyStates, mayNameItems } from "../core/item-links";
import { socialForbidden } from "./errors";

/** Every copy a text names (the card limit does not apply here). */
const copiesIn = (text: string): string[] =>
	mayNameItems(text)
		? readItemMentions(text, Number.POSITIVE_INFINITY)
				.filter((item) => item.place === "copy")
				.map((item) => item.ref)
		: [];

/**
 * Throws 403 when `text` shares a copy the viewer may not share. Copies the
 * text already had before an edit (`previous`) are not asked about again.
 */
export async function assertItemsShareable(
	viewerId: string,
	text: string,
	previous = ""
): Promise<void> {
	const before = new Set(copiesIn(previous));
	const added = copiesIn(text).filter((serial) => !before.has(serial));
	if (added.length === 0) {
		return;
	}
	const copies = [...(await copyStates(added)).values()];
	if (copies.some((copy) => copy.wrapped)) {
		throw socialForbidden("A wrapped present cannot be shared.");
	}
	// A copy on the market is on show for everyone already.
	if (copies.some((c) => c.privateOwner && c.privateOwner !== viewerId)) {
		throw socialForbidden(
			"Only its owner can share an item from a private inventory."
		);
	}
}

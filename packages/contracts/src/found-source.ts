// The words of one waiting item (#1963): what the player did for it, who sent
// it, or the plain line of how it came. The window, its notification and the
// game's own message read them from here. Zod-free, like ./found.
import { FOUND_LINES, type FoundItem } from "./found";
import { sourceGroup, sourceHref, sourceLine } from "./item-source";

type Told = Pick<FoundItem, "earned" | "from" | "method">;

/** A gift is told by who sent it, never by what somebody did for it. */
const earnedOf = ({ earned, method }: Told) =>
	method === "gift" ? null : (earned ?? null);

const plainLine = ({ from, method }: Told): string =>
	method === "gift" && from ? `Gift from ${from}` : FOUND_LINES[method];

/** "Reached level 42", "Gift from Dana", or the general line when unknown. */
export function foundLine(item: Told): string {
	const earned = earnedOf(item);
	return earned ? sourceLine(earned) : plainLine(item);
}

/** The heading over items of one source: "Level 42". */
export function foundGroup(item: Told): string {
	const earned = earnedOf(item);
	return earned ? sourceGroup(earned) : plainLine(item);
}

/** The page of what the player did, when it has one. */
export function foundHref(item: Told): string | null {
	const earned = earnedOf(item);
	return earned ? sourceHref(earned) : null;
}

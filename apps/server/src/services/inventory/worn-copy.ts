// Which copy of a worn name tag or title is the one shown, when its owner has
// several: the loadout slot remembers the item, not the copy. An Unusual copy
// (#1449) comes first, then one with a style (#1678), then the one its owner
// changed last with a tool item (a Paint Can #1357, a Title Resizer #1676),
// else the first. The site's title (../titles/equipped.ts) and the game's
// loadout section (../game/items/sections.ts) both ask here, so they never pick
// two copies.
import { hasAnyStyle } from "./style-view";

type When = Date | string | null | undefined;

/** The fields of a copy the choice is read from. */
export interface WornCandidate {
	paint?: { at?: When; key: string; spec: string } | null;
	styles?: readonly string[] | null;
	titleSize?: { at?: When; percent: number } | null;
	unusual?: number | null;
}

const ms = (at: When): number => new Date(at ?? 0).getTime();

/** When the owner last changed the copy with a tool, ms (-1 when never). */
const changedAt = ({ paint, titleSize }: WornCandidate): number =>
	Math.max(
		paint?.key && paint.spec ? ms(paint.at) : -1,
		titleSize?.percent ? ms(titleSize.at) : -1
	);

/** Whether `copy` is shown rather than `kept`. */
export const wornBefore = (
	copy: WornCandidate,
	kept: WornCandidate
): boolean => {
	const unusual = Number(Boolean(copy.unusual)) - Number(Boolean(kept.unusual));
	const styled = Number(hasAnyStyle(copy)) - Number(hasAnyStyle(kept));
	const first = unusual || styled;
	return first === 0 ? changedAt(copy) > changedAt(kept) : first > 0;
};

// The name of a store item as a reader sees it, and the search over it.
import { plainText } from "@hype/contracts/colour-codes";
import { itemSearchPattern, itemSearchText } from "@hype/contracts/item-search";

/**
 * Legacy names embed in-game colour codes (#RRGGBB) and SQL-doubled quotes;
 * strip them for display. The one parser is `plainText`
 * (@hype/contracts/colour-codes): a code is "#" plus exactly 6 hex digits,
 * also when the letter it colours is a hex digit ("#3379852" reads "2").
 */
export const cleanItemName = (name: string): string => plainText(name).trim();

/**
 * Upper-cased "QUALITY NAME" without colour codes: the text item searches look
 * at. `fn`, the item's function, adds the words of a Halloween spell (#1681).
 */
export const itemSearchName = (
	quality: string,
	name: string,
	fn?: string | null
): string => itemSearchText({ function: fn, name, quality });

/**
 * The store items a search finds, for a query on `store_items`: the one rule
 * of every item search (@hype/contracts/item-search) on `searchName`. Never
 * match `name`: it holds the colour codes (#1744). A blank search is `{}`.
 */
export function itemSearchFilter(search: string | null | undefined): {
	searchName?: { $regex: string };
} {
	const pattern = itemSearchPattern(search);
	return pattern === null ? {} : { searchName: { $regex: pattern } };
}

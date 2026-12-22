// The inventory's category in the address bar (/inventory?category=Chest), so
// a view can be linked and survives a reload. Pure (bun-tested).
import { ITEM_CATEGORIES } from "./constants";

/** Every item, the default view: no `category` in the address. */
export const ANY = "Any";

/** Profile cosmetics (Flair and the Wardrobe kinds); own backpack only. */
export const COSMETICS = "Cosmetics";

/**
 * Chests. On your own backpack this is where they are opened (#1335; until
 * then /arcade/chests, which redirects here).
 */
export const CHESTS = "Chest";

/** The category chips: on your own backpack Cosmetics and Chests come first. */
export function inventoryCategories(isMine: boolean): string[] {
	return isMine
		? [
				ANY,
				COSMETICS,
				CHESTS,
				...ITEM_CATEGORIES.filter((name) => name !== CHESTS),
			]
		: [ANY, ...ITEM_CATEGORIES];
}

/** The category an address asks for ("Any" for none or one it cannot show). */
export function categoryFromParam(
	param: string | null | undefined,
	isMine: boolean
): string {
	const wanted = param?.trim().toLowerCase();
	if (!wanted) {
		return ANY;
	}
	const name = wanted === "chests" ? "chest" : wanted;
	return (
		inventoryCategories(isMine).find((c) => c.toLowerCase() === name) ?? ANY
	);
}

/** `query` with the category set; the other parameters stay. */
export function withCategory(query: string, category: string): string {
	const params = new URLSearchParams(query);
	if (category === ANY) {
		params.delete("category");
	} else {
		params.set("category", category);
	}
	const text = params.toString();
	return text ? `?${text}` : "";
}

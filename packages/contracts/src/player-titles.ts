// Titles as inventory items (#945): the stored item type, the loadout slot
// and how a title item's text is read. A title is a normal item of type
// "Player Title" (players read "Title", ./item-type-names.ts). Its colour is
// the item's `function`, 6 hex digits like a name tag; the game shows it
// lifted for contrast (./title-colour.ts). Titles a role or a result brings
// carry a `StoreItem.titleKey` (./title-keys.ts) and are handed out and taken
// back by the server (services/titles/grants.ts).
//
// Pure data and functions: web, native and the server import this file.

import { isBuildingTitleItemType } from "./building-titles";
import { isPetTitleItemType } from "./pets/title-item";

/** The stored item type of a title. Never "Title": "Hud Title" contains it. */
export const TITLE_ITEM_TYPE = "Player Title";

/** The loadout slot of the title (next free id after the chat bubbles, 69-76). */
export const TITLE_SLOT_ID = 77;

/** The slot's key in the game's loadout (game-contract LOADOUT_SLOTS). */
export const TITLE_SLOT_KEY = "title";

/**
 * The stored picture of every title item (#1171): the legacy name tag. The
 * site draws it as a tag in the title's colour with the title's words on it
 * (web generated-art.tsx); a plain <img> client shows the name tag itself.
 */
export const TITLE_ITEM_IMAGE = "images/items/name_tag.png";

/** Item names of titles start with this; the shown text is the rest. */
export const TITLE_NAME_PREFIX = "Title: ";

/** Whether an item type is the title type (exact: "Hud Title" is not one). */
export const isTitleItemType = (type: string | null | undefined): boolean =>
	(type ?? "").trim() === TITLE_ITEM_TYPE;

const TITLE_HEX = /^#?([0-9a-f]{6})$/i;

/**
 * A title item's own colour, "RRGGBB" (#517), for the item views the server
 * sends (`effect`), so every picture and preview card draws the tag in it.
 * A building title (./building-titles.ts, #1346) and a pet title
 * (./pets/title-item.ts, #1949) have one the same way. Null for other items and
 * for a title without its own colour (it shows its rarity's colour, which the
 * picture already knows).
 */
export function titleColourCode(item: {
	function?: string | null;
	type?: string | null;
}): string | null {
	if (
		!(
			isTitleItemType(item.type) ||
			isBuildingTitleItemType(item.type) ||
			isPetTitleItemType(item.type)
		)
	) {
		return null;
	}
	const own = TITLE_HEX.exec((item.function ?? "").trim())?.[1];
	return own ? own.toUpperCase() : null;
}

/** The words a title item shows: its name without the "Title: " prefix. */
export function titleText(name: string): string {
	const trimmed = name.trim();
	return trimmed.startsWith(TITLE_NAME_PREFIX)
		? trimmed.slice(TITLE_NAME_PREFIX.length).trim()
		: trimmed;
}

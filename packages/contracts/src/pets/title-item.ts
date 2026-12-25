// Pet titles as inventory items (#1949): words a pet carries over its head in
// the game. A pet title is a normal item of type "Pet Title" named "Pet Title:
// <words>"; its colour is the item's `function`, 6 hex digits like a title's
// (../player-titles). It has no loadout slot: its owner puts it on one of their
// pets, and it lies in their inventory all the time (InventoryItem.onPet). A
// pet that leaves its owner leaves the title behind. The titles a pet earns by
// itself are in ./earned-titles.
//
// Pure data and functions: web, native and the server import this file.

/** The stored item type of a pet title. Not one of PET_ITEM_TYPES (../pets). */
export const PET_TITLE_ITEM_TYPE = "Pet Title";

/** Item names of pet titles start with this; the shown text is the rest. */
export const PET_TITLE_NAME_PREFIX = "Pet Title: ";

/** The colour, "RRGGBB", of a pet title without one of its own. */
export const PET_TITLE_COLOUR = "FFFFFF";

/** Whether an item type is the pet title type (a "Limited" one too). */
export const isPetTitleItemType = (type: string | null | undefined): boolean =>
	(type ?? "").includes(PET_TITLE_ITEM_TYPE);

/** The words a pet title shows: its name without the prefix. */
export function petTitleText(name: string): string {
	const trimmed = name.trim();
	return trimmed.startsWith(PET_TITLE_NAME_PREFIX)
		? trimmed.slice(PET_TITLE_NAME_PREFIX.length).trim()
		: trimmed;
}

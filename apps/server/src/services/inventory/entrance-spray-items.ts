// Entrance Theme (#303) and Spray Sound (#306) shop items, one for each sound
// of @hype/contracts/entrance-spray-sounds. titan-effects plays them. The
// ensure job writes the items to the catalog; existing rows (and staff edits)
// stay.
import {
	ENTRANCE_THEME_ITEM_TYPE,
	ENTRANCE_THEMES,
	type GameSound,
	type GameSoundQuality,
	SPRAY_SOUND_ITEM_TYPE,
	SPRAY_SOUNDS,
} from "@hype/contracts/entrance-spray-sounds";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/** Legacy ids 5100 and 5150 on, clear of the conjured items (up to 4971). */
export const ENTRANCE_THEME_FIRST_ID = 5100;
export const SPRAY_SOUND_FIRST_ID = 5150;

/** Integer cents by quality, the same as the say sounds. */
const PRICE = {
	Common: 999,
	Epic: 14_999,
	Legendary: 49_999,
	Rare: 9999,
	Uncommon: 4999,
} as const satisfies Record<GameSoundQuality, number>;

const itemsOf = (
	type: string,
	firstId: number,
	sounds: readonly GameSound[],
	describe: (hear: string) => string
): CatalogItemDef[] =>
	sounds.map(
		(sound, row): CatalogItemDef => ({
			description: describe(sound.hear),
			function: sound.slug,
			// The site draws this one as a horn (generated-art.tsx).
			image: "images/items/battle_cry.png",
			legacyId: firstId + row,
			name: `${type}: ${sound.name}`,
			price: PRICE[sound.quality],
			quality: sound.quality,
			type,
		})
	);

export const ENTRANCE_SPRAY_ITEMS: readonly CatalogItemDef[] = [
	...itemsOf(
		ENTRANCE_THEME_ITEM_TYPE,
		ENTRANCE_THEME_FIRST_ID,
		ENTRANCE_THEMES,
		(hear) => `When you join a server, everyone on it hears ${hear}.`
	),
	...itemsOf(
		SPRAY_SOUND_ITEM_TYPE,
		SPRAY_SOUND_FIRST_ID,
		SPRAY_SOUNDS,
		(hear) =>
			`When you spray, players near you hear ${hear} and not the spray can.`
	),
];

/** Adds the entrance themes and spray sounds the catalog is missing. */
export const ensureEntranceSprayItems = (
	items: readonly CatalogItemDef[] = ENTRANCE_SPRAY_ITEMS
): Promise<number> => ensureReleasedItems(items);

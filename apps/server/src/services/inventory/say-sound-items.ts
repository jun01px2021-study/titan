// Say Sound shop items (#1697): type the word in the game chat and everyone on
// the server hears the sound (@hype/contracts/say-sounds). titan-saysounds
// plays them and asks for the item once `titan_saysounds_must_own` is on. The
// ensure job writes the items to the catalog; existing rows (and staff edits)
// stay.
import {
	SAY_SOUND_ITEM_TYPE,
	SAY_SOUND_NAME_PREFIX,
	SAY_SOUNDS,
	type SaySound,
	type SaySoundQuality,
} from "@hype/contracts/say-sounds";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/** Legacy ids 4200 on, between the paint cans (4100) and the site looks (4300). */
export const SAY_SOUND_FIRST_ID = 4200;

/** Integer cents by quality. Common is a plain voice line, so it costs less. */
const PRICE = {
	Common: 999,
	Epic: 14_999,
	Legendary: 49_999,
	Rare: 9999,
	Uncommon: 4999,
} as const satisfies Record<SaySoundQuality, number>;

const describeSound = ({ files, hear, word }: SaySound): string => {
	const text = `Type "${word}" in the game chat and everyone on the server hears ${hear}.`;
	return files.length > 1
		? `${text} One of ${files.length} clips plays each time.`
		: text;
};

export const SAY_SOUND_ITEMS: readonly CatalogItemDef[] = SAY_SOUNDS.map(
	(sound, row): CatalogItemDef => ({
		description: describeSound(sound),
		function: sound.slug,
		// The site draws this one as a horn (generated-art.tsx).
		image: "images/items/battle_cry.png",
		legacyId: SAY_SOUND_FIRST_ID + row,
		name: `${SAY_SOUND_NAME_PREFIX}${sound.name}`,
		price: PRICE[sound.quality],
		quality: sound.quality,
		type: SAY_SOUND_ITEM_TYPE,
	})
);

/** Adds the say sounds the catalog is missing. */
export const ensureSaySoundItems = (
	items: readonly CatalogItemDef[] = SAY_SOUND_ITEMS
): Promise<number> => ensureReleasedItems(items);

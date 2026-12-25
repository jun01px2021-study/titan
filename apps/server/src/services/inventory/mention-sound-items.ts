// The Mention Sound shop items (#2013), one for each of our own sounds of
// @hype/contracts/mention-sounds. The free sounds named after chat apps are a
// setting and never an item, so nobody can sell, trade or drop them.
import {
	MENTION_SOUND_ITEM_TYPE,
	MENTION_SOUNDS,
} from "@hype/contracts/mention-sounds";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/** Legacy ids 5350 on, clear of the round music (5300 on). */
export const MENTION_SOUND_FIRST_ID = 5350;

/** Integer cents by quality, the same as the say sounds. */
const PRICE = {
	Common: 999,
	Epic: 14_999,
	Legendary: 49_999,
	Rare: 9999,
	Uncommon: 4999,
} as const satisfies Record<(typeof MENTION_SOUNDS)[number]["quality"], number>;

export const MENTION_SOUND_ITEMS: readonly CatalogItemDef[] =
	MENTION_SOUNDS.map(
		(sound, row): CatalogItemDef => ({
			description: `When somebody mentions you, you hear ${sound.hear}. Only you hear it.`,
			function: sound.slug,
			// The site draws this one as a horn (generated-art.tsx).
			image: "images/items/battle_cry.png",
			legacyId: MENTION_SOUND_FIRST_ID + row,
			name: `${MENTION_SOUND_ITEM_TYPE}: ${sound.name}`,
			price: PRICE[sound.quality],
			quality: sound.quality,
			type: MENTION_SOUND_ITEM_TYPE,
		})
	);

/** Adds the mention sounds the catalog is missing. */
export const ensureMentionSoundItems = (
	items: readonly CatalogItemDef[] = MENTION_SOUND_ITEMS
): Promise<number> => ensureReleasedItems(items);

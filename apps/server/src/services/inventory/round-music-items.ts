// Round Start Music and Round Music (#305) shop items, one for each track of
// @hype/contracts/round-music. titan-effects plays them. The ensure job writes
// the items to the catalog; existing rows (and staff edits) stay.
import type {
	GameSound,
	GameSoundQuality,
} from "@hype/contracts/entrance-spray-sounds";
import {
	ROUND_MUSIC,
	ROUND_MUSIC_ITEM_TYPE,
	ROUND_START_MUSIC,
	ROUND_START_MUSIC_ITEM_TYPE,
} from "@hype/contracts/round-music";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/** Legacy ids 5250 and 5300 on, clear of the backblings (5200 on). */
export const ROUND_START_MUSIC_FIRST_ID = 5250;
export const ROUND_MUSIC_FIRST_ID = 5300;

/** Integer cents by quality, the same as the entrance themes. */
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
	tracks: readonly GameSound[],
	describe: (hear: string) => string
): CatalogItemDef[] =>
	tracks.map(
		(track, row): CatalogItemDef => ({
			description: describe(track.hear),
			function: track.slug,
			// The site draws this one as music (generated-art.tsx).
			image: "images/items/rem.png",
			legacyId: firstId + row,
			name: `${type}: ${track.name}`,
			price: PRICE[track.quality],
			quality: track.quality,
			type,
		})
	);

export const ROUND_MUSIC_ITEMS: readonly CatalogItemDef[] = [
	...itemsOf(
		ROUND_START_MUSIC_ITEM_TYPE,
		ROUND_START_MUSIC_FIRST_ID,
		ROUND_START_MUSIC,
		(hear) =>
			`When a round starts and your music is picked, everyone on the server hears ${hear}.`
	),
	...itemsOf(
		ROUND_MUSIC_ITEM_TYPE,
		ROUND_MUSIC_FIRST_ID,
		ROUND_MUSIC,
		(hear) =>
			`Plays ${hear} for you, over and over, while you fight outside your spawn room.`
	),
];

/** Adds the round start music and the round music the catalog is missing. */
export const ensureRoundMusicItems = (
	items: readonly CatalogItemDef[] = ROUND_MUSIC_ITEMS
): Promise<number> => ensureReleasedItems(items);

// Test data of the music covers (#1903) for the Web shots workflow, the set
// "round-music" of web-shots-fixtures.mjs: a made-up player owns every Round
// Music and Round Start Music item. "refetch" first, on /inventory/me or
// /loadout. The items, pictures too, are what the live catalog says right now.

import { signedInPage } from "./web-shots-signed-in.mjs";

const SITE = "https://titan.tf";
const TYPES = ["Round Start Music", "Round Music"];
/** The first slot of the loadout for each type, as in the game. */
const SLOTS = { "Round Music": 100, "Round Start Music": 99 };
const ITEMS_PATH = "/api/inventory/users/me/items";
const ITEM_PATH = "/api/inventory/items/";
/** The items' legacy ids: 7 tracks from 5250 on, 9 from 5300 on. */
const LEGACY_IDS = [
	...Array.from({ length: 7 }, (_, row) => 5250 + row),
	...Array.from({ length: 9 }, (_, row) => 5300 + row),
];

/** One copy of a live catalog item in the test player's inventory. */
const copyOf = (item) => ({
	...item,
	count: 1,
	favourite: false,
	function: "",
	id: `test-round-${item.legacyId}`,
	itemId: item.id,
	level: 42,
	limited: false,
	serial: item.legacyId,
});

async function liveCopies() {
	const pages = await Promise.all(
		TYPES.map(async (type) => {
			const query = new URLSearchParams({ limit: "50", type });
			const answer = await fetch(`${SITE}/api/items/catalog?${query}`);
			if (!answer.ok) {
				throw new Error(`the live catalog answered ${answer.status}`);
			}
			return (await answer.json()).items;
		})
	);
	return pages.flat().map(copyOf);
}

/** The set for one signed-in test player; `inventory` answers their backpack. */
export const roundMusic = (viewer, inventory) => () => {
	let copies = null;
	const owned = () => {
		copies ??= liveCopies();
		return copies;
	};
	/** The answer of the inventory's own test data, with the live copies. */
	const ask = (path) => async (live, query) =>
		inventory(await owned()).reads[path](live, query);
	const slotOf = (type, items) => ({
		category: type,
		favourite: false,
		group: "Cosmetics",
		item: items.find((item) => item.type === type) ?? null,
		label: type,
		poolSize: null,
		random: false,
		rolled: null,
		slot: SLOTS[type],
	});
	return {
		pages: [signedInPage("/loadout", "LoadoutManager")],
		reads: {
			...Object.fromEntries(
				LEGACY_IDS.map((id) => `${ITEM_PATH}test-round-${id}`).map((path) => [
					path,
					ask(path),
				])
			),
			"/api/core/viewer": () => viewer,
			"/api/inventory/loadout": async () => {
				const items = await owned();
				return {
					activePreset: 0,
					presets: Array.from({ length: 8 }, (_, preset) => ({
						preset,
						slots: TYPES.map((type) => slotOf(type, items)),
					})),
				};
			},
			"/api/inventory/loadout/options": async (_live, query) => ({
				items: (await owned()).filter(
					({ type }) => type === query.get("category")
				),
			}),
			"/api/inventory/loadout/weapons": () => ({
				copies: [],
				presets: Array.from({ length: 8 }, (_, preset) => ({
					picks: [],
					preset,
				})),
			}),
			[ITEMS_PATH]: ask(ITEMS_PATH),
		},
		writes: [],
	};
};

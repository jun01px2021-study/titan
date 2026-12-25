// Test data of the Mini Hats (#1998) for the Web shots workflow, the set
// "mini-hats" of web-shots-fixtures.mjs: a made-up player with five hats, two of
// them Unusual, two alike. "refetch" first, then
// - /loadout: the hats on the pet and on the buildings, picked and cleared,
// - /inventory/me: open a hat, its 3D preview, Equip,
// - /inventory/me?category=Chest: press Open, five chests give the five hats,
// - /trading and /trading/history: two hats, one of them on the pet, for an
//   Unusual one.
// The hats are what the live catalog says right now; saves are answered here and
// never reach titan.tf.

import { signedInPage } from "./web-shots-signed-in.mjs";
import { tradeOffer } from "./web-shots-trade.mjs";

const SITE = "https://titan.tf";
const TYPE = "Mini Hat";
const ITEMS_PATH = "/api/inventory/users/me/items";
const PRESETS = [0, 1, 2, 3, 4, 5, 6, 7];

const slots = (label, first) =>
	[0, 1, 2].map((at) => ({
		category: TYPE,
		group: "Cosmetics",
		label: `${label} ${at + 1}`,
		slot: first + at,
	}));
/** The six slots, numbered as in the game. */
const SLOTS = [...slots("Pet Hat", 101), ...slots("Building Hat", 104)];

/** The copies, by the hat's `function`. */
const COPIES = [
	["max_head", { id: 13, name: "Burning Flames" }],
	["towering_pillar", { id: 17, name: "Sunbeams" }],
	["ghostly_gibus", null],
	["ghostly_gibus", null],
	["bmoc", null],
];

async function liveCopies() {
	const query = new URLSearchParams({ limit: "50", type: TYPE });
	const answer = await fetch(`${SITE}/api/items/catalog?${query}`);
	if (!answer.ok) {
		throw new Error(`the live catalog answered ${answer.status}`);
	}
	const { items } = await answer.json();
	return COPIES.map(([slug, unusual], at) => {
		const item = items.find(({ image }) => image.endsWith(`/${slug}.webp`));
		if (!item) {
			throw new Error(`no ${slug} in the live catalog`);
		}
		return {
			...item,
			count: 1,
			favourite: false,
			function: slug,
			id: `test-hat-${at}`,
			itemId: item.id,
			level: 87 - at * 9,
			limited: false,
			serial: 900_100 + at,
			unusual,
		};
	});
}

/** The hats as a trade names them: `id` is the item's. */
const entries = (items) =>
	items.map(({ count, favourite, id, itemId, ...item }) => ({
		favourite,
		inventoryItemId: id,
		item: { ...item, id: itemId },
	}));

/** Five chests with the five hats in them, once the live catalog named them. */
function chests(owned, chestOpen) {
	const shape = chestOpen();
	let set = null;
	const ready = async () => {
		const pulls = (await owned()).map((hat) => ({ ...hat, id: undefined }));
		set ??= chestOpen(pulls);
		return set;
	};
	return {
		reads: Object.fromEntries(
			Object.keys(shape.reads).map((path) => [
				path,
				async (...asked) => (await ready()).reads[path](...asked),
			])
		),
		writes: shape.writes.map(({ method, path }, at) => ({
			answer: async (...asked) => (await ready()).writes[at].answer(...asked),
			method,
			path,
		})),
	};
}

const SLOT = /^\/api\/inventory\/loadout\/(\d)\/(\d+)$/;

/** The set for one signed-in test player; `inventory` answers their backpack. */
export const miniHats = (viewer, inventory, chestOpen) => () => {
	let copies = null;
	const owned = () => {
		copies ??= liveCopies();
		return copies;
	};
	const boxes = chests(owned, chestOpen);
	const trade = tradeOffer(async () => {
		const all = entries(await owned());
		return { mine: [all[2], all[4]], theirs: [all[1]] };
	});
	const ask = (path) => async (live, query) =>
		inventory(await owned()).reads[path](live, query);
	/** "preset/slot" -> the copy in it. */
	const worn = new Map([
		["0/101", 2],
		["0/102", 0],
		["0/104", 4],
		["0/105", 1],
	]);
	const viewOf = (items, preset, def) => ({
		...def,
		favourite: false,
		item: items[worn.get(`${preset}/${def.slot}`)] ?? null,
		poolSize: null,
		random: false,
		rolled: null,
	});
	const slotOf = async (preset, slot) =>
		viewOf(
			await owned(),
			preset,
			SLOTS.find((def) => def.slot === Number(slot))
		);
	/** Takes a copy out of the slot of the preset it is in, if any. */
	const leave = (preset, copy) => {
		for (const [key, at] of worn) {
			if (at === copy && key.startsWith(`${preset}/`)) {
				worn.delete(key);
				return Number(key.split("/")[1]);
			}
		}
		return null;
	};
	return {
		pages: [signedInPage("/loadout", "LoadoutManager"), ...trade.pages],
		reads: {
			...trade.reads,
			...boxes.reads,
			...Object.fromEntries(
				COPIES.map((_, at) => `/api/inventory/items/test-hat-${at}`).map(
					(path) => [path, ask(path)]
				)
			),
			"/api/core/viewer": () => viewer,
			"/api/inventory/loadout": async () => {
				const items = await owned();
				return {
					activePreset: 0,
					presets: PRESETS.map((preset) => ({
						preset,
						slots: SLOTS.map((def) => viewOf(items, preset, def)),
					})),
				};
			},
			"/api/inventory/loadout/options": async (_live, query) => ({
				items: query.get("category") === TYPE ? await owned() : [],
			}),
			"/api/inventory/loadout/owned": async () => ({
				activePreset: 0,
				items: (await owned()).map(({ id, itemId }, copy) => ({
					id,
					itemId,
					slots: SLOTS.map(({ slot }) => slot),
					worn: PRESETS.flatMap((preset) =>
						SLOTS.filter(
							({ slot }) => worn.get(`${preset}/${slot}`) === copy
						).map(({ label, slot }) => ({ label, preset, slot }))
					),
				})),
			}),
			"/api/inventory/loadout/weapons": () => ({
				copies: [],
				presets: PRESETS.map((preset) => ({ picks: [], preset })),
			}),
			[ITEMS_PATH]: ask(ITEMS_PATH),
			"/api/market/inventory": async () => ({ items: entries(await owned()) }),
		},
		writes: [
			...boxes.writes,
			...trade.writes,
			{
				answer: async ([, preset, slot], { inventoryId }) => {
					const copy = Number(inventoryId.split("-").at(-1));
					const from = leave(preset, copy);
					worn.set(`${preset}/${slot}`, copy);
					const movedFrom = from === Number(slot) ? null : from;
					return { slot: { ...(await slotOf(preset, slot)), movedFrom } };
				},
				method: "PUT",
				path: SLOT,
			},
			{
				answer: async ([, preset, slot]) => {
					worn.delete(`${preset}/${slot}`);
					return { slot: await slotOf(preset, slot) };
				},
				method: "DELETE",
				path: SLOT,
			},
		],
	};
};

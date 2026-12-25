// Test data of Open, Use and Equip where you are (#2030) for the Web shots
// workflow, the set "one-press" of web-shots-fixtures.mjs: a made-up player
// owns three chests, two EXP packs and an emote of the live catalog.
// "refetch" first, then on /items/870-chest press Open, on
// /items/2520-small-exp-pack press Use, on /items/1861-angry-pepe press Equip.
// The items' popovers have the same buttons. No write reaches titan.tf.
import { EMOTE, equip } from "./web-shots-equip.mjs";
import { chestItem } from "./web-shots-item-card.mjs";

const CHEST = {
	...chestItem("Common Chest", "Common", ""),
	function: "Chest",
	image: "images/items/miscellaneous/chest.png",
	itemId: "6b17c15cc0fdef37b62cd6bd",
	legacyId: 870,
	levelRange: null,
	type: "Miscellaneous",
};
const PACK = {
	...chestItem("Small EXP Pack", "Common", ""),
	count: 1,
	favourite: false,
	id: "test-copy-pack",
	image: "images/items/exppacks/small.png",
	itemId: "6b17c15fc0fdef37b62cf6b8",
	legacyId: 2520,
	levelRange: null,
	serial: null,
	type: "Miscellaneous",
};
/** What the chests give first: the emote, so it can be put on at once. */
const PULL = {
	...chestItem(EMOTE.name, EMOTE.quality, ""),
	image: EMOTE.image,
	itemId: EMOTE.id,
	legacyId: EMOTE.legacyId,
	type: EMOTE.type,
};

/** The player's copies, as `/api/items/catalog/:ref/mine` tells them. */
const MINE = new Map([
	[CHEST.itemId, [3, "open", "test-chest-0"]],
	[EMOTE.id, [1, null, `test-copy-${EMOTE.id}`]],
	[PACK.itemId, [2, "use", PACK.id]],
]);
const mineOf = (id) => {
	const [copies, action, copyId] = MINE.get(id);
	return { copies, copy: { action, id: copyId }, sellableId: copyId };
};
const MINE_PATH = /^\/api\/items\/catalog\/([^/]+)\/mine$/;
const USE = /^\/api\/inventory\/items\/test-copy-pack\/use$/;

/** The set; `inventory` and `chestOpen` are those of web-shots-fixtures.mjs. */
export const onePress = (viewer, inventory, chestOpen) => () => {
	const loadout = equip(viewer)();
	const chests = chestOpen([PULL, PULL, PULL], CHEST);
	const chestRow = {
		...CHEST,
		count: 1,
		favourite: false,
		id: "test-chest-0",
		serial: null,
	};
	const items = inventory([PACK, chestRow]);
	const chestPath = "/api/inventory/items/test-chest-0";
	return {
		reads: {
			...items.reads,
			...loadout.reads,
			...chests.reads,
			"/api/inventory/places/*": (live) => ({
				...live,
				owned: MINE.get(live.itemId)?.[0] ?? 0,
			}),
			"/api/items/catalog/*": (live, _query, path) => {
				const id = MINE_PATH.exec(path)?.[1];
				return MINE.has(id) ? mineOf(id) : live;
			},
			[chestPath]: () => {
				const shown = items.reads[chestPath]();
				return { ...shown, actions: { ...shown.actions, primary: "open" } };
			},
		},
		writes: [
			...loadout.writes,
			...chests.writes,
			{
				answer: () => ({ message: "You used the Small EXP Pack." }),
				method: "POST",
				path: USE,
			},
		],
	};
};

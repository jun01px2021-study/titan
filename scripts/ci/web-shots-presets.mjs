// The loadout presets (#2024) of the Web shots workflow. `withPresets` gives
// every set that has a loadout the answer the page reads now, made from its
// old one. The set "presets" of web-shots-fixtures.mjs is a made-up player
// with a renamed preset, a ninth one and picks per class: "refetch" on
// /loadout. No write reaches titan.tf.
import { SHOP_ITEMS } from "./web-shots-equip.mjs";
import { signedInPage } from "./web-shots-signed-in.mjs";

const LOADOUT = "/api/inventory/loadout";
const LIST = `${LOADOUT}/presets`;
const OWNED = `${LOADOUT}/owned`;
/** The picks of one class are kept at the preset plus this times the class. */
const LAYER_STEP = 100_000;

const letterOf = (id) => String.fromCharCode(65 + id);
const presetOf = (id, more = {}) => ({
	classes: [],
	id,
	locks: [],
	name: letterOf(id),
	named: false,
	perClass: false,
	shuffle: null,
	...more,
});
const LETTERS = Array.from({ length: 8 }, (_, id) => presetOf(id));

/** The old answer (every slot of every preset) as the one with layers. */
const listOf = ({ activePreset, presets: rows }) => ({
	activePreset,
	layers: Object.fromEntries(
		rows.map(({ preset, slots }) => [
			preset,
			slots.filter(({ item, random }) => item || random),
		])
	),
	presets: LETTERS,
	randomPreset: null,
	serverPresets: {},
	slots: (rows[0]?.slots ?? []).map(({ category, group, label, slot }) => ({
		category,
		group,
		label,
		slot,
	})),
});

/** The reads of a set, with the presets added where it has a loadout. */
export function withPresets(reads) {
	const all = { ...reads };
	const loadout = reads[LOADOUT];
	if (loadout && !reads[LIST]) {
		all[LIST] = async (...ask) => listOf(await loadout(...ask));
	}
	const owned = reads[OWNED];
	if (owned) {
		all[OWNED] = async (...ask) => ({
			presets: LETTERS,
			...(await owned(...ask)),
		});
	}
	return all;
}

const many = (group, label, ids) =>
	ids.map((slot, i) => ({
		category: label,
		group,
		label: ids.length > 1 ? `${label} ${i + 1}` : label,
		slot,
	}));
const SLOTS = [
	...many("Cosmetics", "Trail", [16]),
	...many("Emotes", "Emote", [2, 18, 19, 20]),
	...many("Chat Bubbles", "Chat Bubble", [69, 70, 71]),
];

const [EMOTE, BUBBLE, TRAIL] = SHOP_ITEMS;
const pick = (slot, item) => ({
	...SLOTS.find((def) => def.slot === slot),
	favourite: false,
	item: {
		...item,
		function: item.effect ?? "",
		itemId: item.id,
		limited: false,
		typeExplanation: null,
	},
	poolSize: null,
	random: false,
	rolled: null,
});

/** The emote of one class only. */
const OWN_EMOTE = {
	...EMOTE,
	id: "test-item-own",
	image: "images/items/emotes/1855.png",
	name: ":B1:",
	quality: "Epic",
};

const SCOUT = 1;
const SPY = 8;
const NAMED = 2;
const NINTH = 8;

/** The set for one signed-in test player. */
export const presets = (viewer) => () => ({
	pages: [signedInPage("/loadout", "LoadoutManager")],
	reads: {
		"/api/core/viewer": () => viewer,
		[LIST]: () => ({
			activePreset: NAMED,
			layers: {
				0: [pick(16, TRAIL)],
				[NAMED]: [pick(16, TRAIL), pick(2, EMOTE)],
				[NAMED + LAYER_STEP * SCOUT]: [pick(2, OWN_EMOTE), pick(69, BUBBLE)],
				[NAMED + LAYER_STEP * SPY]: [pick(18, EMOTE)],
				[NINTH]: [pick(2, EMOTE)],
			},
			presets: [
				presetOf(0),
				presetOf(NAMED, {
					locks: [16],
					name: "Sunday best",
					named: true,
					perClass: true,
				}),
				presetOf(1),
				...LETTERS.slice(3),
				presetOf(NINTH, {
					classes: [SPY],
					name: "Sneaky",
					named: true,
					shuffle: { from: "favourites", when: "round" },
				}),
			],
			randomPreset: null,
			serverPresets: {},
			slots: SLOTS,
		}),
		[`${LOADOUT}/weapons`]: () => ({ copies: [], presets: [] }),
	},
	writes: [],
});

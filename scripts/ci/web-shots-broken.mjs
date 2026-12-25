// Test data of broken weapons (#1599) for the Web shots workflow, the set
// "broken" of web-shots-fixtures.mjs: a made-up player has five kept weapons,
// three of them broken. The first one is also a gift and a favourite, so its
// tile has every mark. "refetch" first, then on /inventory/me: the tiles, the
// filter "Broken weapons", and press one for its window.

const ICONS = "/assets/tf/icons/backpack/weapons";
const MINIGUN = `${ICONS}/w_models/w_minigun.webp`;
const PICKAXE = `${ICONS}/c_models/c_pickaxe/c_pickaxe.webp`;
const BROKEN = { left: 0, max: 400, name: "Broken", percent: 0 };

const weapon = (number, name, image, wear, fields) => ({
	acquiredAt: "2026-12-20T12:00:00.000Z",
	count: 1,
	description: "",
	equipped: false,
	favourite: false,
	function: "",
	id: String(number).padStart(24, "0"),
	image,
	itemId: `test-item-${number}`,
	legacyId: null,
	level: 10 + number,
	levelRange: null,
	limited: false,
	name,
	price: 0,
	quality: "Common",
	sale: 0,
	serial: 900_020 + number,
	single: true,
	tradable: true,
	type: "Custom Weapon",
	uncraftable: false,
	wear,
	...fields,
});

const WEAPONS = [
	weapon(1, "Heavy's Minigun", MINIGUN, BROKEN, {
		favourite: true,
		gift: {
			at: "2026-12-20T12:00:00.000Z",
			giver: null,
			kind: "gift",
			via: null,
		},
	}),
	weapon(2, "Soldier's Escape Plan", PICKAXE, BROKEN),
	weapon(3, "Giant Heavy's Minigun", MINIGUN, BROKEN, { quality: "Mythic" }),
	weapon(4, "Heavy's Minigun", MINIGUN, {
		left: 212,
		max: 400,
		name: "Field-Tested",
		percent: 53,
	}),
	weapon(5, "Soldier's Escape Plan", PICKAXE, {
		left: 380,
		max: 400,
		name: "Factory New",
		percent: 95,
	}),
];

const ITEMS = "/api/inventory/users/me/items";
const isBroken = ({ wear }) => wear.left === 0;

/** What the "Broken weapons" filter leaves: all, "only" broken, or none. */
const filtered = (filter) => {
	if (!filter) {
		return WEAPONS;
	}
	return WEAPONS.filter((row) => isBroken(row) === (filter === "only"));
};

export const brokenWeapons = (viewer, inventory) => () => {
	const { reads } = inventory(WEAPONS);
	return {
		reads: {
			...reads,
			"/api/core/viewer": () => viewer,
			[ITEMS]: (live, query) => {
				const rows = filtered(query.get("broken"));
				const answer = inventory(rows).reads[ITEMS](live, query);
				const broken = WEAPONS.filter(isBroken).length;
				return { ...answer, facets: { ...answer.facets, broken } };
			},
		},
		writes: [],
	};
};

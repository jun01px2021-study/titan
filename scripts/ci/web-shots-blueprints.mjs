// Test data of the Blueprints page and the Weapon Repair Kit (#1658) for the
// Web shots workflow, the set "weapon-kits" of web-shots-fixtures.mjs: a
// made-up player with worn custom weapons and one kit. "refetch" first, then on
// - /blueprints/weapon-repair-kit: "Fill for me", "Craft" and the red button.
//   The three weapons are gone then and the player has the new kit,
// - /inventory/me: open the kit, use it, pick a weapon and repair it.
// The craft and the repair answer as the server would; nothing is sent to it.

const AT = "2026-12-20T12:00:00.000Z";
const ICONS = "/assets/tf/icons/backpack/weapons";
/** What a repair that works gives back, in percent of the full durability. */
const SUCCESS = 50;

/** An inventory id: 24 hex digits that no copy on titan.tf has. */
const idOf = (number) => String(number).padStart(24, "0");

const WEAR_NAMES = [
	[80, "Factory New"],
	[60, "Minimal Wear"],
	[40, "Field-Tested"],
	[20, "Well-Worn"],
	[0, "Battle Scarred"],
];
function wearOf(left, max) {
	const percent = Math.floor((left * 100) / max);
	const [, name] = WEAR_NAMES.find(([over]) => percent > over);
	return { left, max, name, percent };
}

const MINIGUN = `${ICONS}/w_models/w_minigun.webp`;
const PICKAXE = `${ICONS}/c_models/c_pickaxe/c_pickaxe.webp`;
const stat = (text, tone = "good") => ({ text, tone });

/** One of the player's copies: enough for the inventory and for crafting. */
const copy = (number, fields) => ({
	acquiredAt: AT,
	count: 1,
	description: "",
	equipped: false,
	favourite: false,
	function: "",
	id: idOf(number),
	inTrade: false,
	itemId: `test-item-${number}`,
	legacyId: null,
	level: null,
	levelRange: null,
	limited: false,
	listed: false,
	price: 0,
	sale: 0,
	serial: null,
	tradable: true,
	uncraftable: false,
	...fields,
});
const weapon = (number, name, quality, image, wear, stats) =>
	copy(number, {
		image,
		level: 10 + number,
		name,
		quality,
		single: true,
		stats,
		type: "Custom Weapon",
		wear,
	});

const WEAPONS = [
	weapon(1, "Heavy's Minigun", "Common", MINIGUN, wearOf(60, 400), [
		stat("+20% damage bonus"),
	]),
	weapon(2, "Soldier's Escape Plan", "Common", PICKAXE, wearOf(140, 400), [
		stat("+15% faster firing speed"),
	]),
	weapon(3, "Heavy's Minigun", "Common", MINIGUN, wearOf(230, 400), [
		stat("+10% faster move speed on wearer"),
	]),
	weapon(4, "Giant Heavy's Minigun", "Mythic", MINIGUN, wearOf(180, 900), [
		stat("+50% damage bonus"),
	]),
	weapon(5, "Giant Soldier's Pickaxe", "Mythic", PICKAXE, wearOf(900, 900), [
		stat("+40% faster firing speed"),
	]),
];

const KIT = {
	description:
		"Use it on a worn custom weapon you own to give it durability back.",
	function: "weapon-repair",
	image: "art/items/weapon-repair-kit.svg",
	itemId: "test-item-weapon-repair-kit",
	name: "Weapon Repair Kit",
	quality: "Rare",
	type: "Weapon Repair Kit",
};
const defOf = ({ description, image, itemId, name, quality, type }) => ({
	description,
	image,
	itemId,
	name,
	quality,
	type,
});

const CRAFT = /^\/api\/blueprints\/weapon-repair-kit\/craft$/;
const REPAIR = /^\/api\/inventory\/items\/([0-9a-f]{24})\/repair$/;

/** The set for one signed-in test player. */
export const weaponKits = (viewer, inventory) => () => {
	const kit = copy(100, KIT);
	const made = copy(101, KIT);
	let owned = [kit, ...WEAPONS];
	const history = [];

	const craft = (_match, { inputs }) => {
		const used = Object.values(inputs);
		const destroyed = owned.filter(({ id }) => used.includes(id));
		const record = {
			blueprintId: "weapon-repair-kit",
			blueprintName: KIT.name,
			craftedAt: new Date().toISOString(),
			destroyed: destroyed.map(defOf),
			id: idOf(200),
			quantity: 1,
			result: defOf(KIT),
			tradable: true,
		};
		owned = [made, ...owned.filter(({ id }) => !used.includes(id))];
		history.unshift(record);
		return {
			inventoryId: made.id,
			message: `You crafted a ${KIT.name}.`,
			record,
		};
	};
	const repair = ([, id], { toolId }) => {
		const before = owned.find((row) => row.id === id);
		const { left, max } = before.wear;
		const added = Math.round((max * SUCCESS) / 100);
		const item = { ...before, wear: wearOf(Math.min(max, left + added), max) };
		owned = owned.flatMap((row) => {
			if (row.id === toolId) {
				return [];
			}
			return row.id === id ? [item] : [row];
		});
		return {
			item,
			message: `Repaired. Your weapon is at ${item.wear.percent}% now.`,
			repair: { after: item.wear, before: before.wear, outcome: "success" },
		};
	};

	return {
		reads: {
			...inventory([kit, made]).reads,
			"/api/blueprints/me": () => ({
				craftedToday: {},
				history,
				inventory: owned.filter(({ single }) => single),
				viewer: { name: viewer.user.name, userId: viewer.user.id },
			}),
			"/api/core/viewer": () => viewer,
			// The repair window asks for the category "Weapon".
			"/api/inventory/users/me/items": (live, query) => {
				const weapons = query.get("category") === "Weapon";
				const asked = new URLSearchParams(query);
				if (weapons) {
					asked.delete("category");
				}
				const rows = weapons ? owned.filter(({ single }) => single) : owned;
				return inventory(rows).reads["/api/inventory/users/me/items"](
					live,
					asked
				);
			},
		},
		writes: [
			{ answer: craft, method: "POST", path: CRAFT },
			{ answer: repair, method: "POST", path: REPAIR },
		],
	};
};

// Test data of the Blueprints page and the weapon kits (#1658, #1844) for the
// Web shots workflow, the set "weapon-kits" of web-shots-fixtures.mjs: a
// made-up player with custom weapons, a kit of each and the blueprints of both
// (#1895), none of the bulk ones. "refetch" first, then on
// - /blueprints/weapon-repair-kit (or weapon-reinforcement-kit): "Fill for me",
//   "Craft" and the red button. The weapons and the blueprint are gone then and
//   the player has the new kit,
// - /inventory/me: open a kit, use it on a weapon.
// The answers are as the server's would be; nothing is sent to it.

const AT = "2026-12-20T12:00:00.000Z";
const ICONS = "/assets/tf/icons/backpack/weapons";
/** What a good repair and a reinforcement give, in percent of full durability. */
const ADDED = 50;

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
	return { left, max, name: left > max ? "Reinforced" : name, percent };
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
		// As on the server: "Fill for me" leaves these out.
		byHand: quality === "Mythic",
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
	weapon(6, "Heavy's Minigun", "Common", MINIGUN, wearOf(300, 400), [
		stat("+15% damage bonus"),
	]),
	weapon(7, "Soldier's Escape Plan", "Common", PICKAXE, wearOf(350, 400), [
		stat("+10% faster firing speed"),
	]),
	// Reinforced once: the window of a Reinforcement Kit shows the part over 100%.
	weapon(8, "Soldier's Escape Plan", "Common", PICKAXE, wearOf(520, 400), [
		stat("+25% damage bonus"),
	]),
];

const REPAIR_KIT = {
	description:
		"Use it on a worn custom weapon you own to give it durability back.",
	function: "weapon-repair",
	image: "art/items/weapon-repair-kit.webp",
	itemId: "test-item-weapon-repair-kit",
	name: "Weapon Repair Kit",
	quality: "Rare",
	type: "Weapon Repair Kit",
};
const REINFORCE_KIT = {
	description:
		"Use it on a custom weapon at full durability to put 50% more on top.",
	function: "weapon-reinforce",
	image: "art/items/weapon-reinforcement-kit.webp",
	itemId: "test-item-weapon-reinforcement-kit",
	name: "Weapon Reinforcement Kit",
	quality: "Epic",
	type: "Weapon Reinforcement Kit",
};
/** What each blueprint makes, by its id. */
const MAKES = {
	"weapon-reinforcement-kit": REINFORCE_KIT,
	"weapon-repair-kit": REPAIR_KIT,
};
/**
 * The live item id of each recipe's blueprint. The page gets its recipes with
 * the HTML, so test data cannot change which blueprint a recipe asks for.
 */
const PLAN_IDS = {
	"weapon-reinforcement-kit": "6b2d3cd2d41506658d2292c8",
	"weapon-repair-kit": "6b2d3cd2d41506658d2292c7",
};
const plan = (number, id, legacyId, quality) =>
	copy(number, {
		description: "One craft on the Blueprints page uses it up.",
		image: `art/items/${id}-blueprint.webp`,
		itemId: PLAN_IDS[id],
		legacyId,
		name: `${MAKES[id].name} Blueprint`,
		quality,
		type: "Blueprint",
	});
const craftable = ({ single, type }) => single || type === "Blueprint";

const defOf = ({ description, image, itemId, name, quality, type }) => ({
	description,
	image,
	itemId,
	name,
	quality,
	type,
});

const CRAFT = /^\/api\/blueprints\/([a-z-]+)\/craft$/;
const REINFORCE = /^\/api\/inventory\/items\/([0-9a-f]{24})\/reinforce$/;
const REPAIR = /^\/api\/inventory\/items\/([0-9a-f]{24})\/repair$/;

/** The window of a blueprint: nobody buys it, and only a craft uses it up. */
const planWindows = (plans, reads) =>
	Object.fromEntries(
		plans.map(({ id }) => {
			const path = `/api/inventory/items/${id}`;
			const { actions, ...rest } = reads[path]();
			return [
				path,
				() => ({
					...rest,
					actions: { ...actions, primary: null, sellable: false },
				}),
			];
		})
	);

/** The set for one signed-in test player. */
export const weaponKits = (viewer, inventory) => () => {
	const kits = [copy(100, REPAIR_KIT), copy(101, REINFORCE_KIT)];
	const made = copy(102, REPAIR_KIT);
	const plans = [
		plan(110, "weapon-repair-kit", 6100, "Common"),
		plan(111, "weapon-repair-kit", 6100, "Common"),
		plan(112, "weapon-reinforcement-kit", 6101, "Uncommon"),
	];
	let owned = [...kits, ...plans, ...WEAPONS];
	const history = [];

	const craft = ([, blueprintId], { inputs }) => {
		const kit = MAKES[blueprintId];
		const used = Object.values(inputs);
		const destroyed = owned.filter(({ id }) => used.includes(id));
		const record = {
			blueprintId,
			blueprintName: kit.name,
			craftedAt: new Date().toISOString(),
			destroyed: destroyed.map(defOf),
			id: idOf(200),
			quantity: 1,
			result: defOf(kit),
			tradable: true,
		};
		owned = [
			{ ...made, ...kit },
			...owned.filter(({ id }) => !used.includes(id)),
		];
		history.unshift(record);
		return {
			inventoryId: made.id,
			message: `You crafted a ${kit.name}.`,
			record,
		};
	};
	/** Spends the kit on the weapon, which then has up to `most` percent. */
	const spend = (id, toolId, most) => {
		const picked = owned.find((row) => row.id === id);
		const before = picked.wear;
		const { left, max } = before;
		const added = left + Math.round((max * ADDED) / 100);
		const after = wearOf(Math.min((max * most) / 100, added), max);
		const item = { ...picked, wear: after };
		owned = owned.flatMap((row) => {
			if (row.id === toolId) {
				return [];
			}
			return row.id === id ? [item] : [row];
		});
		return { after, before, item };
	};
	const repair = ([, id], { toolId }) => {
		const { after, before, item } = spend(id, toolId, 100);
		return {
			item,
			message: `Repaired. Your weapon is at ${after.percent}% now.`,
			repair: { after, before, outcome: "success" },
		};
	};
	const reinforce = ([, id], { toolId }) => {
		const { after, before, item } = spend(id, toolId, 200);
		return {
			item,
			message: `Reinforced. Your weapon is at ${after.percent}% now.`,
			reinforcement: { after, before },
		};
	};

	const { reads } = inventory([...kits, ...plans, made]);
	return {
		reads: {
			...reads,
			...planWindows(plans, reads),
			"/api/blueprints/me": () => ({
				craftedToday: {},
				history,
				inventory: owned.filter(craftable),
				viewer: { name: viewer.user.name, userId: viewer.user.id },
			}),
			"/api/core/viewer": () => viewer,
			// The window of a kit asks for the category "Weapon".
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
			{ answer: reinforce, method: "POST", path: REINFORCE },
		],
	};
};

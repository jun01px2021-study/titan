// Test data of the item upgrades (#342, #298, #265) for the Web shots workflow,
// the set "upgrades" of web-shots-fixtures.mjs: a made-up player with nine
// copies of one hat and twelve plain Common items. "refetch" first, then on
// - /inventory/me: open the first hat. Its window has "Enchant" and "Combine
//   duplicates"; tick copies, then hold a button. The first try fails, the
//   second one works.
// - /blueprints/trade-up-common: "Fill for me", "Craft" and the red button. The
//   recipes come with the page's HTML, so this one needs them live.
// The answers are as the server's would be; nothing is sent to it.

const AT = "2026-12-20T12:00:00.000Z";
const HAT = {
	image: "/assets/tf/icons/backpack/player/items/soldier/soldier_pot.webp",
	itemId: "test-item-hat",
	name: "Stainless Pot",
	type: "Hat",
};
/** What one Common duplicate gives, and the XP of each level. */
const GIVES = 900;
const xpFor = (level) => 1800 + 150 * (level - 1);

/** An inventory id: 24 hex digits that no copy on titan.tf has. */
const idOf = (number) => String(number).padStart(24, "0");

const copy = (number, fields) => ({
	acquiredAt: AT,
	count: 1,
	description: "",
	equipped: false,
	favourite: false,
	function: "",
	id: idOf(number),
	inTrade: false,
	legacyId: null,
	level: null,
	levelRange: null,
	limited: false,
	listed: false,
	price: 1000,
	quality: "Common",
	sale: 0,
	serial: 900_000 + number,
	tradable: true,
	uncraftable: false,
	worth: 100,
	...fields,
});

const HATS = Array.from({ length: 9 }, (_, at) =>
	copy(700 + at, { ...HAT, level: at === 0 ? 12 : 1 })
);
const SPARES = Array.from({ length: 12 }, (_, at) =>
	copy(720 + at, {
		...HAT,
		itemId: `test-item-spare-${at % 4}`,
		name: `Test Hat ${(at % 4) + 1}`,
	})
);

const COMBINE = /^\/api\/inventory\/items\/([0-9a-f]{24})\/combine$/;
const CRAFT = /^\/api\/blueprints\/(trade-up-[a-z]+)\/craft$/;
const ENCHANT = /^\/api\/inventory\/items\/([0-9a-f]{24})\/enchant$/;

const defOf = ({ description, image, itemId, name, quality, type }) => ({
	description,
	image,
	itemId,
	name,
	quality,
	type,
});

/** The set for one signed-in test player. */
export const upgrades = (viewer, inventory) => () => {
	let owned = [...HATS, ...SPARES];
	const [kept] = HATS;
	let progress = { level: 12, xp: 600 };
	let tries = 0;
	const history = [];

	const upgradesOf = () => ({
		combine: {
			...progress,
			closed: null,
			duplicates: owned
				.filter(({ id, itemId }) => itemId === HAT.itemId && id !== kept.id)
				.map(({ id, serial }) => ({
					gives: GIVES,
					id,
					level: 1,
					serial,
					xp: 0,
				})),
		},
		enchant: {
			chance: 90,
			closed: null,
			cost: 1000,
			from: "Common",
			to: "Uncommon",
		},
	});
	const combine = (_match, { copies }) => {
		owned = owned.filter(({ id }) => !copies.includes(id));
		let { level, xp } = progress;
		xp += copies.length * GIVES;
		while (xp >= xpFor(level)) {
			xp -= xpFor(level);
			level += 1;
		}
		progress = { level, xp };
		return {
			...progress,
			message: `Your copy is level ${level} now.`,
			used: copies.length,
		};
	};
	const enchant = () => {
		tries += 1;
		const worked = tries > 1;
		return {
			balance: 1_000_000,
			item: { ...defOf(kept), quality: worked ? "Uncommon" : "Common" },
			message: worked
				? "It worked. Your item is Uncommon now."
				: "It did not work. Your item is still Common.",
			worked,
		};
	};
	const craft = ([, blueprintId], { inputs }) => {
		const used = Object.values(inputs);
		const result = {
			...defOf(kept),
			itemId: "test-item-made",
			quality: "Uncommon",
		};
		const record = {
			blueprintId,
			blueprintName: "Trade up Common to Uncommon",
			craftedAt: new Date().toISOString(),
			destroyed: owned.filter(({ id }) => used.includes(id)).map(defOf),
			id: idOf(750),
			quantity: 1,
			result,
			tradable: true,
		};
		owned = owned.filter(({ id }) => !used.includes(id));
		history.unshift(record);
		return {
			inventoryId: idOf(751),
			message: `You crafted a ${result.name}.`,
			record,
		};
	};

	const { reads } = inventory(owned);
	return {
		reads: {
			...reads,
			"/api/blueprints/me": () => ({
				craftedToday: {},
				history,
				inventory: owned,
				viewer: { name: viewer.user.name, userId: viewer.user.id },
			}),
			"/api/core/viewer": () => viewer,
			"/api/inventory/users/me/items": (live, query) =>
				inventory(owned).reads["/api/inventory/users/me/items"](live, query),
			[`/api/inventory/items/${kept.id}/upgrades`]: upgradesOf,
		},
		writes: [
			{ answer: combine, method: "POST", path: COMBINE },
			{ answer: craft, method: "POST", path: CRAFT },
			{ answer: enchant, method: "POST", path: ENCHANT },
		],
	};
};

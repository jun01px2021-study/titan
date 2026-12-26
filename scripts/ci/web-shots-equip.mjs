// Test data of the Equip step (#1498) for the Web shots workflow, the set
// "equip" of web-shots-fixtures.mjs: a made-up player owns three live shop
// items. "refetch" first, then on /shop?category=Emote&search=Angry+Pepe
// (or Chat Bubble and Calculated, or Trail and 8 Bit Mushroom) press Equip
// or buy it, or check out all three on /cart. No write reaches titan.tf.
// "loadout equip-slow" is for /loadout: a slot's picker offers the emote, and
// each save takes SLOW_MS (#1533). With "equip-fail" no save gets through.

const range = (from) => Array.from({ length: 8 }, (_, i) => from + i);
const slots = (group, label, ids) =>
	ids.map((slot, i) => ({
		category: group,
		group,
		label: ids.length > 1 ? `${label} ${i + 1}` : label,
		slot,
	}));

/** The slots these items fit, numbered as in the game. */
const SLOTS = [
	...slots("Cosmetics", "Trail", [16]),
	...slots("Emotes", "Emote", [2, 18, 19, 20, 21, 31, 32, 33]),
	...slots("Sprays", "Spray", range(52)),
	...slots("Chat Bubbles", "Chat Bubble", range(69)),
];
const slotsOf = (...groups) =>
	SLOTS.filter((s) => groups.includes(s.group)).map((s) => s.slot);

const item = (fields) => ({
	description: "",
	effect: null,
	featured: false,
	parentId: null,
	previewable: false,
	quality: "Rare",
	sale: 0,
	...fields,
	salePrice: fields.price,
});

/** Live shop items, named by their live ids. */
export const EMOTE = item({
	id: "6b17c15ec0fdef37b62ce516",
	image: "images/items/emotes/1861.png",
	legacyId: 1861,
	name: "Angry Pepe",
	price: 3999,
	type: "Emote",
});
const BUBBLE = item({
	effect: "#FFFFFF|Calculated.",
	id: "6b2a9097c32bb8d98d963264",
	image: "images/items/name_tag.png",
	legacyId: 4919,
	name: "Calculated.",
	price: 400,
	type: "Chat Bubble",
});
const TRAIL = item({
	id: "6b17c15cc0fdef37b62cd6fe",
	image: "images/items/trails/8bitmushroom.png",
	legacyId: 1136,
	name: "Trail: 8 Bit Mushroom",
	price: 9999,
	quality: "Epic",
	type: "Trail",
});
export const SHOP_ITEMS = [EMOTE, BUBBLE, TRAIL];
const FITS = new Map([
	[EMOTE.id, slotsOf("Emotes", "Sprays")],
	[BUBBLE.id, slotsOf("Chat Bubbles")],
	[TRAIL.id, [16]],
]);

/** What the loadout already holds: another emote in the first slot. */
const WORN = {
	...EMOTE,
	id: "test-item-worn",
	image: "images/items/emotes/1855.png",
	name: ":B1:",
	quality: "Epic",
};

const toDef = ({ effect, id, salePrice: _price, ...rest }) => ({
	...rest,
	function: effect ?? "",
	itemId: id,
	limited: false,
	typeExplanation: null,
});

const TOTAL = SHOP_ITEMS.reduce((sum, { price }) => sum + price, 0);
const purchase = (items) => ({
	currency: "credits",
	items: items.map(({ id, name, price, quality }) => ({
		id,
		level: 87,
		name,
		price,
		quality,
	})),
	purchaseId: "test-purchase",
	recipient: null,
	replayed: false,
	total: items.reduce((sum, { price }) => sum + price, 0),
});

const EQUIP = /^\/api\/inventory\/loadout\/(\d)\/(\d+)$/;
const BUY = /^\/api\/commerce\/shop\/buy$/;
const CHECKOUT = /^\/api\/commerce\/cart\/checkout$/;

const SLOW_MS = 6000;

/** The set for one signed-in test player. */
export const equip = (viewer) => () => {
	let inCart = SHOP_ITEMS;
	const worn = new Map([["0/2", WORN]]);
	const viewOf = (preset, def) => {
		const shown = worn.get(`${preset}/${def.slot}`);
		return {
			...def,
			favourite: false,
			item: shown ? toDef(shown) : null,
			poolSize: null,
			random: false,
			rolled: null,
		};
	};
	return {
		reads: {
			"/api/commerce/cart": () => ({
				count: inCart.length,
				lines: inCart.map((row) => ({
					item: row,
					lineTotal: row.price,
					quantity: 1,
					unitPrice: row.price,
				})),
				total: inCart.length > 0 ? TOTAL : 0,
			}),
			"/api/core/viewer": () => viewer,
			"/api/inventory/loadout": () => ({
				activePreset: 0,
				presets: range(0).map((preset) => ({
					preset,
					slots: SLOTS.map((def) => viewOf(preset, def)),
				})),
			}),
			"/api/inventory/loadout/owned": () => ({
				activePreset: 0,
				items: SHOP_ITEMS.map(({ id }) => ({
					id: `test-copy-${id}`,
					itemId: id,
					slots: FITS.get(id),
					worn: range(0).flatMap((preset) =>
						SLOTS.filter(
							({ slot }) => worn.get(`${preset}/${slot}`)?.id === id
						).map(({ label, slot }) => ({ label, preset, slot }))
					),
				})),
			}),
		},
		writes: [
			{
				answer: ([, preset, slot], { inventoryId }) => {
					const put =
						SHOP_ITEMS.find(({ id }) => inventoryId.endsWith(id)) ?? EMOTE;
					worn.set(`${preset}/${slot}`, put);
					const def = SLOTS.find((s) => s.slot === Number(slot));
					return { slot: viewOf(preset, def) };
				},
				method: "PUT",
				path: EQUIP,
			},
			{
				answer: (_match, { itemId }) =>
					purchase(SHOP_ITEMS.filter(({ id }) => id === itemId)),
				method: "POST",
				path: BUY,
			},
			{
				answer: () => {
					inCart = [];
					return purchase(SHOP_ITEMS);
				},
				method: "POST",
				path: CHECKOUT,
			},
		],
	};
};

/** The same player, whose saves all fail: the script blocks them. */
const equipFail = (viewer) => () => ({
	reads: equip(viewer)().reads,
	writes: [],
});

/** The same player, whose slot picker offers the emote and whose saves are slow. */
const equipSlow = (viewer) => () => {
	const { reads, writes } = equip(viewer)();
	return {
		reads: {
			...reads,
			"/api/inventory/loadout/options": () => ({
				items: [
					{
						...toDef(EMOTE),
						count: 1,
						favourite: false,
						id: `test-copy-${EMOTE.id}`,
						level: 87,
						serial: 900_010,
					},
				],
			}),
		},
		writes: writes.map((write) => ({
			...write,
			answer: async (...sent) => {
				await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
				return write.answer(...sent);
			},
		})),
	};
};

/** Its sets, by the name `SHOT_FIXTURES` gives. */
export const equipSets = (viewer) => ({
	equip: equip(viewer),
	"equip-fail": equipFail(viewer),
	"equip-slow": equipSlow(viewer),
});

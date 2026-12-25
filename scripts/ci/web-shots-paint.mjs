// Test data of painted trails and backblings (#309) for the Web shots workflow,
// the set "paint" of web-shots-fixtures.mjs: a made-up player owns a Custom
// Paint Can, a painted trail, one with a gradient, a painted backbling, their
// plain ones and a name tag. "refetch" first, on /inventory/me: open the can and
// press "Use Paint Can". The answers have the shape of the live API.

const copy = (id, item) => ({
	count: 1,
	description: "",
	favourite: false,
	id,
	itemId: `test-item-${id}`,
	legacyId: null,
	level: 42,
	levelRange: null,
	limited: false,
	paint: null,
	price: 0,
	quality: "Epic",
	sale: 0,
	serial: null,
	...item,
});

const trail = {
	function: "materials/sprites/trails/icloud.vmt",
	image: "images/items/trails/icloud.png",
	type: "Trail",
};
const backbling = {
	function: "lantern",
	image: "art/items/backbling-lantern.webp",
	type: "Backbling",
};
const painted = (spec) => ({
	at: "2026-12-20T12:00:00.000Z",
	key: "custom",
	spec,
});

const PAINT = /^\/api\/inventory\/items\/([a-z-]+)\/paint$/;

/** The set for one signed-in test player; `inventory` answers their backpack. */
export const paint = (viewer, inventory) => () => {
	const owned = [
		copy("paint-can", {
			function: "custom",
			image: "images/items/name_paint.png",
			name: "Custom Paint Can",
			quality: "Legendary",
			type: "Paint Can",
		}),
		copy("plain-trail", { ...trail, name: "Cloud Trail" }),
		copy("painted-trail", {
			...trail,
			name: "Cloud Trail",
			paint: painted("FF6A88"),
		}),
		copy("moving-trail", {
			...trail,
			name: "Cloud Trail",
			paint: painted("pulse 4 FF6A88 7CF2B0 6FA8FF"),
		}),
		copy("plain-backbling", { ...backbling, name: "Backbling: Lantern" }),
		copy("painted-backbling", {
			...backbling,
			name: "Backbling: Lantern",
			paint: painted("66FF99"),
		}),
		copy("plain-tag", {
			function: "e7b53b",
			image: "images/items/name_tag.png",
			name: "Name Tag: Arcade",
			type: "Name Tag",
		}),
	];
	return {
		reads: {
			...inventory(owned).reads,
			"/api/core/viewer": () => viewer,
			"/api/inventory/loadout/options": (_live, query) => ({
				items: owned.filter(({ type }) => type === query.get("category")),
			}),
		},
		writes: [
			{
				answer: ([, id], { spec }) => {
					const item = owned.find((one) => one.id === id);
					item.paint = painted(spec);
					return { item, message: "Painted Custom." };
				},
				method: "POST",
				path: PAINT,
			},
		],
	};
};

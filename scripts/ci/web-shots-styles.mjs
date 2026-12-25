// Test data of the item styles (#1678) for the Web shots workflow, the set
// "styles" of web-shots-fixtures.mjs: a made-up player owns an awarded title and
// a medal with a level, a badge, and a title from a chest. Only the last one
// has a bin icon (#1469, #2019). "refetch" first, on /inventory/me: open one and
// pick "Show level" under Style. The answers have the shape of the live API.

const LEVEL = 5;

const copy = (id, item) => ({
	count: 1,
	description: "",
	favourite: false,
	id,
	itemId: `test-item-${id}`,
	legacyId: null,
	level: null,
	levelRange: null,
	limited: false,
	price: 0,
	quality: "Legendary",
	sale: 0,
	serial: null,
	styles: { level: LEVEL, offered: ["level"], picked: [] },
	...item,
});

const STYLE = /^\/api\/inventory\/items\/([a-z-]+)\/style$/;

/** The set for one signed-in test player; `inventory` answers their backpack. */
export const styles = (viewer, inventory) => () => {
	const owned = [
		copy("styled-title", {
			function: "7AB8FF",
			image: "images/items/name_tag.png",
			name: "Title: Architect",
			titleKey: "contributor.5",
			type: "Player Title",
		}),
		copy("plain-title", {
			function: "FF7A45",
			image: "images/items/name_tag.png",
			name: "Title: Boss",
			quality: "Rare",
			styles: undefined,
			type: "Player Title",
		}),
		copy("styled-medal", {
			function: "medal:contributor-5",
			image: "art/medals/contributor-5.webp",
			name: "Contributor V",
			type: "Medal",
		}),
		copy("kept-badge", {
			function: "",
			image: "images/items/badges/summer_coin.png",
			name: "Summer Wars 2017 Coin",
			quality: "Titanium",
			styles: undefined,
			type: "Badge",
		}),
	];
	return {
		reads: {
			...inventory(owned).reads,
			"/api/core/viewer": () => viewer,
		},
		writes: [
			{
				answer: ([, id], { on, style }) => {
					const item = owned.find((one) => one.id === id);
					item.styles = { ...item.styles, picked: on ? [style] : [] };
					return { item, message: `${item.name} was changed.` };
				},
				method: "PUT",
				path: STYLE,
			},
		],
	};
};

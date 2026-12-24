// Test data of the new items window (#1963) for the Web shots workflow: the
// window opens by itself on any page. "items-found" has one item per kind of
// source, shown one at a time ('click:button:text-is("Next")' between them);
// "items-found-grid" has enough different items for the grid with its headings.

const CHEST = "images/items/miscellaneous/chest.png";
const art = (name) => `art/items/${name}.webp`;
const SERVER = "Test Server 1";
const SEEN = /^\/api\/inventory\/found\/seen$/;

const DROP = { kind: "loot", server: SERVER };
const CONTRACT = { kind: "contract", name: "Rocket Science" };
const CHALLENGE = {
	id: "test-campaign",
	kind: "challenge",
	name: "Win 5 rounds as Medic",
};
const LEVEL = { kind: "level-up", numbers: [42] };

/** One waiting item: its name, quality and picture, and how it was earned. */
const waiting = ([name, quality, image, earned, more], index) => ({
	catalogId: null,
	color: null,
	earned,
	from: null,
	id: `test-found-${index}`,
	image,
	itemId: `test-found-item-${index}`,
	method: "reward",
	name,
	quality,
	...more,
});

const STEPS = [
	["Gift Wrap", "Common", art("gift-wrap"), DROP, { method: "drop" }],
	[
		"Chat Megaphone",
		"Uncommon",
		art("chat-megaphone"),
		CONTRACT,
		{ method: "contract" },
	],
	["Encore Ticket", "Rare", art("encore-ticket"), CHALLENGE],
	["Giant Yourself", "Epic", art("giant-yourself"), LEVEL],
	[
		"Legendary Chest",
		"Legendary",
		CHEST,
		null,
		{ from: "Test Player", method: "gift" },
	],
];

/** Two level ups give the same chest: they stay two tiles. */
const GRID = [
	...STEPS,
	["Rare Chest", "Rare", CHEST, LEVEL],
	["Rare Chest", "Rare", CHEST, LEVEL],
	["Rare Chest", "Rare", CHEST, { kind: "level-up", numbers: [43] }],
	["Deflator", "Rare", art("deflator"), CONTRACT, { method: "contract" }],
	[
		"Golden Key",
		"Rare",
		art("golden-key"),
		{ kind: "weekly-playtime", numbers: [10] },
	],
	["Name Tag: Arcade", "Common", "images/items/name_tag.png", null],
];

/** The window with these items, for one signed-in test player. */
const itemsFound = (viewer, items) => () => {
	let left = items.map(waiting);
	return {
		reads: {
			"/api/core/viewer": () => viewer,
			"/api/inventory/found": () => ({ items: left }),
		},
		writes: [
			{
				answer: (_match, body) => {
					const ids = body?.ids ?? [];
					left = left.filter(({ id }) => !ids.includes(id));
					return { ids, seen: ids.length };
				},
				method: "POST",
				path: SEEN,
			},
		],
	};
};

export const foundSteps = (viewer) => itemsFound(viewer, STEPS);
export const foundGrid = (viewer) => itemsFound(viewer, GRID);

// Test data of a purchase in the shop for the Web shots workflow, the sets
// "shop-buy" and "shop-buy-look" of web-shots-fixtures.mjs. The site look can
// be put on after the purchase; /loadout/website, with "wardrobe-looks" named
// before "shop-buy-look" and "refetch" first, shows it bought and worn.

import { profileOf } from "./web-shots-wardrobe.mjs";

/** The shop items the test player buys: live ones, named by their live ids. */
const BOUGHT = {
	id: "6b26a0a0241e21f7de36799d",
	level: 87,
	name: "Dud Nuke",
	price: 9999,
	quality: "Epic",
};

/** A site item (/shop?category=Site+Look&search=Party+hat). */
export const PARTY_HAT = {
	id: "6b2a43196fae653228550d4c",
	level: null,
	look: { hat: "hat-party" },
	name: "Party hat",
	price: 3000,
	quality: "Common",
};

const SHOP_BUY = /^\/api\/commerce\/shop\/buy$/;
const EQUIP = /^\/api\/flair\/equip$/;
const LOADOUT = '\\"callbackURL\\":\\"/loadout/website\\"';

/** What the player wears on the website, as /api/flair/mine. */
const flairOf = (look, { bought, worn }) => ({
	badgeYear: null,
	credits: 0,
	equipped: worn,
	items: [],
	kept: [],
	owned: bought ? Object.values(look) : [],
	progress: {
		battlepassLevel: 0,
		contracts: 0,
		playtimeHours: 0,
		stats: {
			assists: 0,
			deaths: 0,
			kills: 0,
			level: 1,
			questsCompleted: 0,
			roundsWon: 0,
		},
	},
});

/** The site look after its purchase: owned, then put on. */
function siteLook({ id, look }) {
	const state = { bought: false, worn: {} };
	return {
		buy: () => {
			state.bought = true;
		},
		pages: [
			// The Loadout is a page of its own: there it was bought and put on before.
			(html) => {
				if (html.includes(LOADOUT)) {
					state.bought = true;
					state.worn = look;
				}
				return html;
			},
		],
		reads: {
			"/api/flair/mine": () => flairOf(look, state),
			"/api/inventory/loadout/owned": () => ({
				activePreset: 0,
				items: state.bought
					? [{ id: "test-copy-look", itemId: id, slots: [], worn: [] }]
					: [],
			}),
		},
		writes: [
			{
				answer: (_match, { itemId, kind }) => {
					state.worn = itemId ? { [kind]: itemId } : {};
					return { equipped: state.worn };
				},
				method: "PUT",
				path: EQUIP,
			},
		],
	};
}

/** Buying in the shop (/shop?category=Consumable&search=Dud+Nuke, "refetch" first). */
export const shopBuy =
	(viewer, bought = BOUGHT) =>
	() => {
		const look = bought.look ? siteLook(bought) : null;
		return {
			pages: look?.pages,
			reads: {
				// The Loadout's figure waits for the profile.
				"/api/core/viewer": () =>
					look ? { ...viewer, profile: profileOf(viewer) } : viewer,
				...look?.reads,
			},
			writes: [
				{
					answer: () => {
						look?.buy();
						return {
							currency: "credits",
							items: [bought],
							purchaseId: "test-purchase",
							recipient: null,
							replayed: false,
							total: bought.price,
						};
					},
					method: "POST",
					path: SHOP_BUY,
				},
				...(look?.writes ?? []),
			],
		};
	};

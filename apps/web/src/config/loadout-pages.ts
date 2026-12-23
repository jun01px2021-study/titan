/**
 * The pages of the Loadout (#1637): the one list behind its four parts
 * (components/tf2/loadout-switch.tsx), the TF2 builder's views
 * (components/tf2/loadouts/loadout-views.tsx), each page's title and
 * description, and the redirects of the old `/loadout?tab=site` links
 * (lib/addresses/loadout.ts).
 */
export const LOADOUT_PAGES = {
	browse: {
		description:
			"Every public TF2 loadout players made on titan.tf, newest or most saved first, for each class.",
		path: "/loadout/tf2/browse",
		title: "Browse TF2 loadouts",
	},
	cosmetics: {
		description:
			"The stances, taunts, avatars and unusual effects you earn by playing on the Titan servers.",
		path: "/loadout/cosmetics",
		title: "Cosmetics",
	},
	mine: {
		description: "The TF2 loadouts you saved, public and private.",
		path: "/loadout/tf2/mine",
		title: "My TF2 loadouts",
	},
	site: {
		description:
			"Everything you wear and own on titan.tf: your look, your wallet, your page background and Titan+ perks.",
		path: "/loadout/site",
		title: "Site look",
	},
	tf2: {
		description:
			"Dress any TF2 class in weapons, cosmetics, paints and unusual effects, and share it as a link.",
		path: "/loadout/tf2",
		title: "TF2 builder",
	},
	titan: {
		description:
			"Your loadout on the Titan servers: every in-game slot, in eight presets.",
		path: "/loadout",
		title: "Loadout",
	},
} as const;

export type LoadoutPageId = keyof typeof LOADOUT_PAGES;

/** What `pageMetadata` takes for one of the pages: the player's own, so not for search. */
export const loadoutSeo = (id: LoadoutPageId) => ({
	...LOADOUT_PAGES[id],
	noindex: true,
});

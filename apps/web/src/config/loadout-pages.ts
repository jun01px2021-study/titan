/**
 * The pages of the Loadout (#1637): the one list behind its two parts
 * (components/tf2/loadout-switch.tsx), each page's title and description, and
 * the redirects of the old `/loadout?tab=site` links
 * (lib/addresses/loadout.ts).
 */
export const LOADOUT_PAGES = {
	site: {
		description:
			"Everything you wear and own on titan.tf: your look, your wallet, your page background and Titan+ perks.",
		path: "/loadout/website",
		title: "Loadout: Website",
	},
	titan: {
		description:
			"Your loadout on the Titan servers: every in-game slot, in as many presets as you like.",
		path: "/loadout",
		title: "Loadout: Game",
	},
} as const;

export type LoadoutPageId = keyof typeof LOADOUT_PAGES;

/** What `pageMetadata` takes for one of the pages: the player's own, so not for search. */
export const loadoutSeo = (id: LoadoutPageId) => ({
	...LOADOUT_PAGES[id],
	noindex: true,
});

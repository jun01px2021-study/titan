/**
 * The pages of Titan+ (#1637): the one list behind the member tabs
 * (components/commerce/plus-your-perks.tsx), each page's title and
 * description, and the redirects of the old `/plus?tab=` links
 * (lib/addresses/account.ts). `/plus` is the offer, and a member's perks.
 */
export const PLUS_PAGES = {
	main: {
		description:
			"titan.tf runs on Titan+ subscriptions, not donations. Subscribers keep the Team Fortress 2 servers running and get perks in game and on the website.",
		path: "/plus",
		title: "Titan+",
	},
	perks: {
		description:
			"Set your Titan+ perks: how you look in game and on the website.",
		path: "/plus/perks",
		title: "Your Titan+ perks",
	},
	plan: {
		description:
			"Your Titan+ plan: how long it runs, how to add months and what it gives you.",
		path: "/plus/plan",
		title: "Titan+ plan and billing",
	},
} as const;

export type PlusTab = Exclude<keyof typeof PLUS_PAGES, "main">;

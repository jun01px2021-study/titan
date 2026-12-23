/**
 * The two pages of the titles (#1637): the one list behind their tabs, titles,
 * descriptions and the redirect of the old `?tab=weekly` links
 * (lib/addresses/community.ts).
 */
export const TITLES_PAGES = {
	daily: {
		description:
			"The titles of the day on Titan: who holds each one now, who has held it the most and who leads the race for the next, worn beside the name on site and in game.",
		path: "/titles",
		tab: "Daily",
		title: "Titles",
	},
	weekly: {
		description:
			"The weekly region owners on Titan: who owns each region this week, who has owned it the most and who leads the race for the next week, with the XP boost they earn.",
		path: "/titles/weekly",
		tab: "Weekly",
		title: "Weekly titles",
	},
} as const;

/** The titles of the day, or the owners of the week. */
export type TitlesTab = keyof typeof TITLES_PAGES;

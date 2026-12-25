// The names and lines of the staff features on /admin/staff/access (#498).
// Apart from ./staff-access, which every staff page loads for its menu.
import type { StaffAccessKey } from "./staff-access";

export interface StaffAccessText {
	/** What the lowest role and everyone above it may do. */
	description: string;
	label: string;
}

export const STAFF_ACCESS_TEXT: Record<StaffAccessKey, StaffAccessText> = {
	challengeCards: {
		description: "Read the challenge cards of players and remove one.",
		label: "Challenge cards",
	},
	chatCommands: {
		description:
			"Add, change and delete the chat commands on /commands. Every moderator can read the page.",
		label: "Chat commands",
	},
	chatReplace: {
		description:
			"Add, change, switch off and delete the words chat swaps for others.",
		label: "Chat replacements",
	},
	dailyQuotes: {
		description: "Add, change, switch off and delete the quote of the day.",
		label: "Quote of the day",
	},
	discord: {
		description: "Post an announcement on the Discord server.",
		label: "Discord announcements",
	},
	familyPhoto: {
		description:
			"Pick the server and the weekends of the family photo, and call one off.",
		label: "Family photo",
	},
	forumTags: {
		description: "Add, change, reorder and delete forum categories and tags.",
		label: "Forum tags",
	},
	gallery: {
		description:
			"Accept and turn down screenshots, stop a player from sending them, and pick map pictures.",
		label: "Screenshots",
	},
	helpers: {
		description: "See which players newcomers thank the most, and who did.",
		label: "Helpers",
	},
	seasonalEvents: {
		description: "Add, change and delete the events on /events/seasonal.",
		label: "Seasonal events",
	},
	siteAlerts: {
		description:
			"Change the alerts on every page and the home page, and the Renown card.",
		label: "Site alerts",
	},
	storms: {
		description:
			"Start and call off Overcharge Storms, and change how often they come.",
		label: "Overcharge Storms",
	},
	tradeCloses: {
		description: "Read where Outpost posts sold, week by week.",
		label: "Outpost sales",
	},
	updates: {
		description:
			"Write, change, hide and delete what is new on the site, the servers and Discord.",
		label: "Updates",
	},
};

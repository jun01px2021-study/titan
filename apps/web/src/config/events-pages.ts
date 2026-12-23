/**
 * The two pages of the events landing (#1637): the one list behind its tabs,
 * titles, descriptions and the redirect of the old `?view=past` links
 * (lib/addresses/community.ts).
 */
export const EVENTS_PAGES = {
	past: {
		description:
			"Every past community event on Titan's Team Fortress 2 servers, newest first: who played, who won, and the official event history grouped by the year it ran.",
		intro: "Community events that have ended and the history of every season.",
		path: "/events/past",
		tab: "Past",
		title: "Past events",
	},
	upcoming: {
		description:
			"Community events on Titan's Team Fortress 2 servers: what is live right now, what starts next and every event on the calendar ahead. Sign up and play.",
		intro:
			"Community events on titan.tf. Register, add them to your calendar and play.",
		path: "/events",
		tab: "Upcoming",
		title: "Events",
	},
} as const;

export type EventsView = keyof typeof EVENTS_PAGES;

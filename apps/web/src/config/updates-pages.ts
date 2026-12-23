import type { UpdateType } from "@hype/contracts/updates-limits";

interface UpdatesPageCopy {
	/** Under the page's title. */
	description: string;
	/** For search results and share cards. */
	seo: string;
	title: string;
}

/**
 * The pages of the Updates hub (#1637): the whole timeline and one page per
 * type. Their addresses are `UPDATE_TYPE_PATHS` (@hype/contracts), which the
 * server's posts link to as well.
 */
export const UPDATES_PAGES: Readonly<
	Record<UpdateType | "all", UpdatesPageCopy>
> = {
	all: {
		description:
			"Every titan.tf update in one timeline: Steam group announcements, blog posts, patch notes, events and promos.",
		seo: "Every Titan update in one timeline: Steam group announcements, blog posts, TF2 server patch notes, events and promos. Filter by type or year, or follow by RSS.",
		title: "Updates",
	},
	announcement: {
		description: "Announcements from the Titan Steam group, newest first.",
		seo: "Announcements from the Titan Steam group since the first servers, newest first. Search them or jump to a year.",
		title: "Announcements",
	},
	blog: {
		description: "Posts and articles from the Titan team, newest first.",
		seo: "The titan.tf blog: posts and articles from the team behind the Titan Team Fortress 2 servers, newest first. Follow it by RSS.",
		title: "Blog",
	},
	event: {
		description:
			"Seasons, holidays and community events on Titan, newest first.",
		seo: "Posts about Titan events: seasons, holidays, Advent calendars and Secret Santa rounds on the Team Fortress 2 servers, newest first.",
		title: "Event posts",
	},
	patch: {
		description: "What changed on the game servers and the site, by patch.",
		seo: "The archive of Titan patch notes: what changed on the Team Fortress 2 servers and on titan.tf, patch by patch. Search them or jump to a year.",
		title: "Patch notes",
	},
	promo: {
		description: "Sales, giveaways and promotions on Titan, newest first.",
		seo: "Sales, giveaways and promotions on titan.tf over the years, newest first. Search them or jump to a year.",
		title: "Promos",
	},
	update: {
		description: "New features on the game servers and the site, newest first.",
		seo: "New features and changes on the Titan Team Fortress 2 servers and on titan.tf, newest first. Search them or jump to a year.",
		title: "Server and site news",
	},
};

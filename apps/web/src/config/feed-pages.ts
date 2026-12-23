import type { FeedTab } from "@/components/social/feed-tabs";

export interface FeedPageText {
	about: string;
	/** Different for every viewer: kept out of search. */
	personal?: boolean;
	title: string;
}

/** Title and description of each tab's own page of the home feed (#1637). */
export const FEED_PAGES: Record<FeedTab, FeedPageText> = {
	following: {
		about: "The newest posts from the players you follow.",
		personal: true,
		title: "Posts From Players You Follow",
	},
	foryou: {
		about: "Posts picked for you from the whole community.",
		personal: true,
		title: "For You",
	},
	guild: {
		about: "The newest posts from the players of your guild.",
		personal: true,
		title: "Guild Posts",
	},
	news: {
		about:
			"Headlines from around Team Fortress 2, collected in Titan's community feed.",
		title: "News Feed",
	},
	players: {
		about:
			"The newest posts from Titan's players: screenshots, stories, questions and plans.",
		title: "Player Posts",
	},
	recent: {
		about:
			"Everything new in Titan's community feed, newest first: player posts, events and news.",
		title: "Recent Posts",
	},
	trending: {
		about: "The posts Titan's players like and answer the most right now.",
		title: "Trending Posts",
	},
};

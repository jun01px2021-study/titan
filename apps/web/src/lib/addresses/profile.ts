import { isFeedTab } from "@/components/social/feed-tabs";
import { LEADERBOARD_CHILDREN } from "@/config/leaderboard-pages";
import { isProfileTab } from "@/config/profile-pages";

import { type AddressRule, pageByKey } from "./rule";

const LEADERBOARDS = "/leaderboards";

/** `couples` -> `/leaderboards/couples`, for every board of the one list. */
const BOARDS = Object.fromEntries(
	LEADERBOARD_CHILDREN.map(({ href }) => [
		href.slice(LEADERBOARDS.length + 1),
		href,
	])
);

const PROFILE = /^\/u\/[^/]+$/;
const FEED = /^\/(?:activity)?$/;
const COLLECTION = /^\/collection(?:\/(?!checklist$)[^/]+)?$/;

/** `?tab=<tab>` and `?view=staff` of a profile are pages below it. */
const PROFILE_TABS: AddressRule = {
	from: PROFILE,
	keys: ["tab", "view"],
	to: (query, pathname) => {
		if (query.get("view") === "staff") {
			return `${pathname}/staff`;
		}
		const tab = query.get("tab");
		if (isProfileTab(tab) && tab !== "activity") {
			return `${pathname}/${tab}`;
		}
		return query.has("tab") || query.has("view") ? pathname : null;
	},
};

/** `?view=checklist` of a collection, yours or a player's, is a page below it. */
const COLLECTION_VIEWS: AddressRule = {
	from: COLLECTION,
	keys: ["view"],
	to: (query, pathname) => {
		if (!query.has("view")) {
			return null;
		}
		return query.get("view") === "checklist"
			? `${pathname}/checklist`
			: pathname;
	},
};

/** The home feed's `?tab=`, on Home and on /activity: `/feed/<tab>`. */
const FEED_TABS: AddressRule = {
	from: FEED,
	keys: ["tab"],
	to: (query, pathname) => {
		if (!query.has("tab")) {
			return null;
		}
		const tab = query.get("tab");
		return isFeedTab(tab) && tab !== "foryou" ? `/feed/${tab}` : pathname;
	},
};

/** Old addresses (#1637) of profiles, the collection book, the home feed and the leaderboards. */
export const PROFILE_ADDRESSES: readonly AddressRule[] = [
	pageByKey(LEADERBOARDS, "tab", BOARDS),
	PROFILE_TABS,
	COLLECTION_VIEWS,
	FEED_TABS,
];

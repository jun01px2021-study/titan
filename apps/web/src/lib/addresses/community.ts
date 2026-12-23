import { UPDATE_TYPE_PATHS } from "@hype/contracts/updates-limits";

import {
	COLLECTIONS_PAGES,
	FAVOURITES_PAGES,
	VOTES_PAGES,
	WORKSHOP_PAGES,
} from "@/config/workshop-pages";

import { type AddressRule, pageByKey } from "./rule";

/** Old addresses (#1637) of news, votes, the workshop, events and titles. */
export const COMMUNITY_ADDRESSES: readonly AddressRule[] = [
	pageByKey("/updates", "type", UPDATE_TYPE_PATHS),
	pageByKey(VOTES_PAGES.all.path, "scope", { mine: VOTES_PAGES.mine.path }),
	{
		// "By Me" alone is a page; the other scopes are filters of the list.
		from: WORKSHOP_PAGES.all.path,
		keys: ["scope"],
		to: (query) =>
			query.get("scope") === "mine" ? WORKSHOP_PAGES.mine.path : null,
	},
	pageByKey(COLLECTIONS_PAGES.all.path, "scope", {
		mine: COLLECTIONS_PAGES.mine.path,
	}),
	pageByKey(FAVOURITES_PAGES.submissions.path, "tab", {
		collections: FAVOURITES_PAGES.collections.path,
	}),
];

import { LEADERBOARD_CHILDREN } from "@/config/leaderboard-pages";

import { type AddressRule, pageByKey } from "./rule";

const LEADERBOARDS = "/leaderboards";

/** `couples` -> `/leaderboards/couples`, for every board of the one list. */
const BOARDS = Object.fromEntries(
	LEADERBOARD_CHILDREN.map(({ href }) => [
		href.slice(LEADERBOARDS.length + 1),
		href,
	])
);

/** Old addresses (#1637) of profiles, the collection book, the home feed and the leaderboards. */
export const PROFILE_ADDRESSES: readonly AddressRule[] = [
	pageByKey(LEADERBOARDS, "tab", BOARDS),
];

// Old addresses of the one Contracts page (titantf/titan#62): the quest
// pool, the challenges hub and the job board became the Daily contracts,
// Campaign contracts and Contract market tabs; the community contract moved
// from Campaign to its own tab, and the LAW modules page is gone (#1504). The path redirects are in
// LEGACY_REDIRECTS (legacy-redirects.ts); the old `/contracts?kind=job` links
// (a filter of the market) are matched on their query here (next.config.ts
// `redirects()`). Next keeps the query string, so a filter in the old link
// still applies on the tab. The links that chose a tab (`?view=pool`,
// `?kind=quest`, `?kind=challenge`) are in lib/addresses/account.ts.
// Anything these do not catch (a mix of kinds, only a sort) is sent on by
// the /contracts page itself (legacyContractsHref in
// components/contracts-hub/hub-tabs.ts). No imports: next.config.ts loads it.

/** The tabs' addresses. */
export const CONTRACTS_TAB_PATHS = {
	bounties: "/contracts/bounties",
	campaign: "/contracts/campaign",
	community: "/contracts/community",
	daily: "/contracts/daily",
} as const;

/** The board kinds (the API's `job`, `side` and `class`) as a comma list. */
const BOARD_KINDS = "(?:job|side|class)(?:,(?:job|side|class))*";

export interface QueryRedirect {
	destination: string;
	/** Next matches the whole value: `^value$`. */
	has: { key: string; type: "query"; value: string }[];
	source: string;
}

/** [query key, value pattern, tab path], first match wins. */
const QUERY_RULES: [string, string, string][] = [
	["kind", BOARD_KINDS, CONTRACTS_TAB_PATHS.bounties],
];

/** Old `/contracts?...` links to their tab (permanent). */
export const CONTRACTS_QUERY_REDIRECTS: QueryRedirect[] = QUERY_RULES.map(
	([key, value, destination]) => ({
		destination,
		has: [{ key, type: "query", value }],
		source: "/contracts",
	})
);

/**
 * [old path, new path]: the quest pool, the challenges hub and its old tabs,
 * and the LAW modules page (staff read the list in the contract designer). The
 * MvM challenge pages (#435) are campaign packs now (#1482).
 * Spread into LEGACY_REDIRECTS; order matters (single pages before the
 * catch-all of /challenges).
 */
export const CONTRACTS_PATH_REDIRECTS: [string, string][] = [
	["/quests", CONTRACTS_TAB_PATHS.daily],
	["/quests/:path+", CONTRACTS_TAB_PATHS.daily],
	// The public pool is staff only now (#1268).
	["/contracts/daily/pool", CONTRACTS_TAB_PATHS.daily],
	["/contracts/campaign/law-modules", "/contracts"],
	["/challenges/law-modules", "/contracts"],
	["/law/modules", "/contracts"],
	["/challenges/community", CONTRACTS_TAB_PATHS.community],
	["/challenges", CONTRACTS_TAB_PATHS.campaign],
	["/challenges/:path+", CONTRACTS_TAB_PATHS.campaign],
	["/challenge", CONTRACTS_TAB_PATHS.campaign],
	["/challengefactory", CONTRACTS_TAB_PATHS.campaign],
];

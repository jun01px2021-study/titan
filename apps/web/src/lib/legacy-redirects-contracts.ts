// Old addresses of the one Contracts page (titantf/titan#62): the quest
// pool, the challenges hub and the job board became the Daily contracts,
// Campaign contracts and Contract market tabs; the community contract moved
// from Campaign to its own tab, and the LAW modules page is gone (#1504). The path redirects are in
// LEGACY_REDIRECTS (legacy-redirects.ts). The market's three kinds are tabs of
// their own (#1667), so `?kind=side` on the old market or on /contracts is
// matched on its query here (next.config.ts `redirects()`). Next keeps the query string, so a filter in the old link
// still applies on the tab. The links that chose a tab (`?view=pool`,
// `?kind=quest`, `?kind=challenge`) are in lib/addresses/account.ts.
// Anything these do not catch (a mix of kinds, only a sort) is sent on by
// the /contracts page itself (legacyContractsHref in
// components/contracts-hub/hub-tabs.ts). No imports: next.config.ts loads it.

/** The tabs' addresses. */
export const CONTRACTS_TAB_PATHS = {
	campaign: "/contracts/campaign",
	community: "/contracts/community",
	daily: "/contracts/daily",
	elite: "/contracts/elite",
	market: "/contracts/market",
	side: "/contracts/side",
} as const;

/** The market's address while its three kinds shared one tab (#1667). */
const OLD_MARKET = "/contracts/bounties";

/** A mix of the board kinds (the API's `job`, `side` and `class`). */
const BOARD_KINDS = "(?:job|side|class)(?:,(?:job|side|class))*";

export interface QueryRedirect {
	destination: string;
	/** Next matches the whole value: `^value$`. */
	has: { key: string; type: "query"; value: string }[];
	source: string;
}

/** [query key, value pattern, tab path], first match wins. */
const QUERY_RULES: [string, string, string][] = [
	["kind", "side", CONTRACTS_TAB_PATHS.side],
	["kind", "class", CONTRACTS_TAB_PATHS.elite],
	["kind", BOARD_KINDS, CONTRACTS_TAB_PATHS.market],
];

/** Old `/contracts?...` and market links to their tab (permanent). */
export const CONTRACTS_QUERY_REDIRECTS: QueryRedirect[] = [
	"/contracts",
	OLD_MARKET,
].flatMap((source) =>
	QUERY_RULES.map(
		([key, value, destination]): QueryRedirect => ({
			destination,
			has: [{ key, type: "query", value }],
			source,
		})
	)
);

/**
 * [old path, new path]: the quest pool, the challenges hub and its old tabs,
 * and the LAW modules page (staff read the list in the contract designer). The
 * MvM challenge pages (#435) are campaign packs now (#1482).
 * Spread into LEGACY_REDIRECTS; order matters (single pages before the
 * catch-all of /challenges).
 */
export const CONTRACTS_PATH_REDIRECTS: [string, string][] = [
	[OLD_MARKET, CONTRACTS_TAB_PATHS.market],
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

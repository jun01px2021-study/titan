// Old addresses of the one Contracts page (titantf/titan#62): the quest
// pool, the challenges hub and the job board became the Daily, Campaign and
// Bounties tabs. The path redirects are in LEGACY_REDIRECTS
// (legacy-redirects.ts); the old `/contracts?kind=...` and `?view=pool` links
// are matched on their query here (next.config.ts `redirects()`). Next keeps
// the query string, so a filter in the old link still applies on the tab.
// Anything these do not catch (a mix of kinds, only a sort) is sent on by
// the /contracts page itself (legacyContractsHref in
// components/contracts-hub/hub-tabs.ts). No imports: next.config.ts loads it.

/** The tabs' addresses. */
export const CONTRACTS_TAB_PATHS = {
	bounties: "/contracts/bounties",
	campaign: "/contracts/campaign",
	daily: "/contracts/daily",
	lawModules: "/contracts/campaign/law-modules",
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
	["view", "pool", CONTRACTS_TAB_PATHS.daily],
	["kind", BOARD_KINDS, CONTRACTS_TAB_PATHS.bounties],
	["kind", "quest", CONTRACTS_TAB_PATHS.daily],
	["kind", "challenge", CONTRACTS_TAB_PATHS.campaign],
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
 * [old path, tab]: the quest pool, the challenges hub and its old tabs, and
 * LAW modules. Spread into LEGACY_REDIRECTS; order matters (law modules
 * before the catch-all of /challenges).
 */
export const CONTRACTS_PATH_REDIRECTS: [string, string][] = [
	["/quests", CONTRACTS_TAB_PATHS.daily],
	["/quests/:path+", CONTRACTS_TAB_PATHS.daily],
	["/challenges/law-modules", CONTRACTS_TAB_PATHS.lawModules],
	["/law/modules", CONTRACTS_TAB_PATHS.lawModules],
	["/challenges", CONTRACTS_TAB_PATHS.campaign],
	["/challenges/:path+", CONTRACTS_TAB_PATHS.campaign],
	["/challenge", CONTRACTS_TAB_PATHS.campaign],
	["/challengefactory", CONTRACTS_TAB_PATHS.campaign],
];

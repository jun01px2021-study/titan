import { BANK_PAGES } from "@/config/bank-pages";
import { PLUS_PAGES } from "@/config/plus-pages";
import { REPORT_PAGES } from "@/config/report-pages";
import { CONTRACTS_TAB_PATHS } from "@/lib/legacy-redirects-contracts";

import { type AddressRule, pageByKey } from "./rule";

/** `/contracts?kind=quest` was a tab; the market's kinds are its filters. */
const KIND_TABS: ReadonlyMap<string | null, string> = new Map<
	string | null,
	string
>([
	["challenge", CONTRACTS_TAB_PATHS.campaign],
	["quest", CONTRACTS_TAB_PATHS.daily],
]);

/** Old addresses (#1637) of Titan+, the bank, contracts, support, settings and the admin pages. */
export const ACCOUNT_ADDRESSES: readonly AddressRule[] = [
	pageByKey("/plus", "tab", {
		perks: PLUS_PAGES.perks.path,
		plan: PLUS_PAGES.plan.path,
	}),
	// `want=plus` (what the trade starts on) stays.
	pageByKey("/bank", "tab", {
		exppacks: BANK_PAGES.expPacks.path,
		sell: BANK_PAGES.convert.path,
		tf2: BANK_PAGES.keys.path,
		trade: BANK_PAGES.trade.path,
		withdraw: BANK_PAGES.withdraw.path,
	}),
	// The public daily pool is gone (#1268): its links open the Daily tab.
	pageByKey("/contracts/daily", "view", {}),
	{
		from: "/contracts",
		keys: ["kind", "view"],
		to: (query) =>
			query.get("view") === "pool"
				? CONTRACTS_TAB_PATHS.daily
				: (KIND_TABS.get(query.get("kind")) ?? null),
	},
	pageByKey("/support/report", "type", {
		bug: REPORT_PAGES.bug.path,
		player: REPORT_PAGES.player.path,
	}),
];

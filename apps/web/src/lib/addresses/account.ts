import { swapHref } from "@/components/commerce/swap/pairs";
import {
	BOUNTY_QUEUE_PAGES,
	FORUM_ADMIN_PAGES,
	MAP_ADMIN_PAGES,
	SUPPLY_ADMIN_PAGES,
	TICKET_QUEUE_PAGES,
	TRADE_BOT_PAGES,
} from "@/config/admin-tab-pages";
import { APPLY_PAGES } from "@/config/apply-pages";
import { BANK_PAGES } from "@/config/bank-pages";
import { LEDGER_PAGES } from "@/config/ledger-pages";
import { PLUS_PAGES } from "@/config/plus-pages";
import { REPORT_PAGES } from "@/config/report-pages";
import { SUPPLY_PAGES } from "@/config/supply-pages";
import { CONTRACTS_TAB_PATHS } from "@/lib/legacy-redirects-contracts";

import { type AddressRule, pageByKey } from "./rule";

/** A staff page whose tabs, one page each now, were values of `key`. */
const adminTabs = (
	from: string,
	key: string,
	pages: Readonly<Record<string, { path: string }>>
) =>
	pageByKey(
		from,
		key,
		Object.fromEntries(
			Object.entries(pages).map(([tab, { path }]) => [tab, path])
		)
	);

/** One player's ledger, for staff. */
const PLAYER_LEDGER = /^\/admin\/commerce\/ledger\/[a-f\d]{24}$/i;

/** `/contracts?kind=quest` was a tab; the market's kinds are its filters. */
const KIND_TABS: ReadonlyMap<string | null, string> = new Map<
	string | null,
	string
>([
	["challenge", CONTRACTS_TAB_PATHS.campaign],
	["quest", CONTRACTS_TAB_PATHS.daily],
]);

/** What "Pay by trade" started on (`want`), on the swap card (#1734). */
function tradeSwap(query: URLSearchParams): string {
	const want = query.get("want");
	if (want === "plus") {
		return swapHref({ get: "plus", pay: "keys" });
	}
	return swapHref({ get: want === "credits" ? want : "gems", pay: "refined" });
}

const CONVERT = swapHref({ get: "credits", pay: "gems" });
const BY_CARD = swapHref({ get: "keys", pay: "card" });

/** The Bank's tabs of before: what they did is on the swap card now. */
const bankTabs = pageByKey("/bank", "tab", {
	// EXP packs are sold in the Supply Store only (#1734).
	exppacks: SUPPLY_PAGES.stock.path,
	sell: CONVERT,
	tf2: BY_CARD,
	withdraw: BANK_PAGES.withdraw.path,
});

/** Old addresses (#1637) of Titan+, the bank, contracts, support, settings and the admin pages. */
export const ACCOUNT_ADDRESSES: readonly AddressRule[] = [
	pageByKey("/plus", "tab", {
		perks: PLUS_PAGES.perks.path,
		plan: PLUS_PAGES.plan.path,
	}),
	{
		from: "/bank",
		keys: ["tab", "want"],
		to: (query, pathname) =>
			query.get("tab") === "trade"
				? tradeSwap(query)
				: bankTabs.to(query, pathname),
	},
	{ from: "/bank/trade", keys: ["want"], to: tradeSwap },
	{ from: "/bank/convert", keys: [], to: () => CONVERT },
	{ from: "/bank/keys", keys: [], to: () => BY_CARD },
	pageByKey("/bank/history", "view", { items: LEDGER_PAGES.items.path }),
	{
		from: PLAYER_LEDGER,
		keys: ["view"],
		// Without `view` it is the page's own address: sent on to itself, it would
		// never open.
		to: (query, pathname) => {
			const view = query.get("view");
			if (view === null) {
				return null;
			}
			return view === "items" ? `${pathname}/items` : pathname;
		},
	},
	// `preview=1&view=` (the form as staff preview it) stay.
	pageByKey("/apply", "position", {
		admin: APPLY_PAGES.admin.path,
		"card-designer": APPLY_PAGES["card-designer"].path,
		hero: APPLY_PAGES.hero.path,
		moderator: APPLY_PAGES.moderator.path,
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
	// The problem trades keep their own `view` (held, reversed and so on). These
	// links were /admin/commerce/key-payments?tab=, which legacy-redirects.ts
	// brings here first.
	adminTabs("/admin/trade-bot", "tab", TRADE_BOT_PAGES),
	adminTabs("/admin/supply", "tab", SUPPLY_ADMIN_PAGES),
	adminTabs("/admin/forum", "view", FORUM_ADMIN_PAGES),
	adminTabs("/admin/servers/maps", "tab", MAP_ADMIN_PAGES),
	adminTabs("/admin/progression/player-bounties", "tab", BOUNTY_QUEUE_PAGES),
	// Map requests are in the Maps section now, not in a queue of tickets (#1629).
	pageByKey("/admin/support/tickets", "queue", {
		maps: MAP_ADMIN_PAGES.requests.path,
		support: TICKET_QUEUE_PAGES.support.path,
	}),
	{
		from: "/admin/support/tickets/maps",
		keys: ["group", "map", "page", "user"],
		to: () => MAP_ADMIN_PAGES.requests.path,
	},
];

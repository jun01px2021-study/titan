/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { cleanAddress } from "../clean-addresses";

/** Where an old link leads now, or null when it is not an old one. */
function leadsTo(link: string): string | null {
	const [path = "", search = ""] = link.split("?");
	return cleanAddress(path, search ? `?${search}` : "");
}

const MOVED: [string, string][] = [
	["/market?tab=mysteryboxes", "/market/bundles"],
	["/market?mysterybox", "/market/bundles"],
	["/market/mystery-boxes", "/market/bundles"],
	["/market/mystery-boxes?q=hat", "/market/bundles?q=hat"],
	["/market?tab=mine", "/market/mine"],
	["/market?tab=mine&sell=64b7f0c2", "/market/mine?sell=64b7f0c2"],
	["/market?tab=listings&q=hat&page=2", "/market?q=hat&page=2"],
	// A tab the Market never had opens the Market itself.
	["/market?tab=posts", "/market"],
	["/market?tab=toString", "/market"],
	["/market/orders?view=open", "/market/orders"],
	["/market/orders?view=closed", "/market/orders/closed"],
	["/market/orders?view=bought", "/market/orders/bought"],
	["/market/orders?view=sold", "/market/orders/sold"],
	["/market/orders?view=gems", "/market/orders"],
	["/trading?view=sent", "/trading/sent"],
	["/trading?view=sent&q=owl", "/trading/sent?q=owl"],
	["/trading?view=history", "/trading/history"],
	["/trading?view=url", "/trading/url"],
	["/trading?view=faq", "/trading/faq"],
	["/trading?view=received", "/trading"],
	["/trading?view=live", "/trading"],
	["/supply?tab=exclusives", "/supply/exclusives"],
	["/supply?tab=stock", "/supply/stock"],
	["/supply?tab=stock&item=x", "/supply/stock?item=x"],
	["/supply?tab=orders", "/supply/my-orders"],
	["/supply?tab=daily", "/supply"],
];

const STAYING = [
	"/market",
	"/market?q=hat&sort=name",
	"/market?sell=64b7f0c2",
	"/market/orders",
	"/trading",
	"/trading?q=owl",
	"/trading/new?partner=1",
	"/supply?item=x",
	"/supply/orders",
];

describe("old addresses of the Market, trading and the Supply", () => {
	test.each(MOVED)("%s leads to %s in one step", (from, to) => {
		expect(leadsTo(from)).toBe(to);
		expect(leadsTo(to)).toBeNull();
	});

	test.each(STAYING)("%s stays", (link) => {
		expect(leadsTo(link)).toBeNull();
	});
});

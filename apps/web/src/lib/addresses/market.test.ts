/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { cleanAddress } from "../clean-addresses";

/** Where an old link leads now, or null when it is not an old one. */
function leadsTo(link: string): string | null {
	const [path = "", search = ""] = link.split("?");
	return cleanAddress(path, search ? `?${search}` : "");
}

const MOVED: [string, string][] = [
	["/market?tab=mysteryboxes", "/market/mystery-boxes"],
	["/market?mysterybox", "/market/mystery-boxes"],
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
];

const STAYING = [
	"/market",
	"/market?q=hat&sort=name",
	"/market?sell=64b7f0c2",
	"/market/orders",
];

describe("old addresses of the Market", () => {
	test.each(MOVED)("%s leads to %s in one step", (from, to) => {
		expect(leadsTo(from)).toBe(to);
		expect(leadsTo(to)).toBeNull();
	});

	test.each(STAYING)("%s stays", (link) => {
		expect(leadsTo(link)).toBeNull();
	});
});

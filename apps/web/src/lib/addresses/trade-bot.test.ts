/// <reference types="bun" />

// The Steam trade bot's staff page had two addresses until #1956: "Key
// payments" and "Withdrawals". The API still sends staff the first one, and old
// notices, logs and bookmarks hold both.
import { describe, expect, test } from "bun:test";

import { TRADE_BOT_PAGES } from "@/config/admin-tab-pages";
import { cleanAddress } from "@/lib/clean-addresses";
import { LEGACY_REDIRECTS } from "@/lib/legacy-redirects";
import { servedRoutes } from "@/lib/testing/app-routes";

const OLD = "/admin/commerce/key-payments";
const PLAYER = "5f0000000000000000000001";

const redirects = new Map(LEGACY_REDIRECTS);
const routes = servedRoutes();
const served = (path: string) =>
	routes.some(({ pattern }) => pattern.test(path));

/** Where a link ends: Next's redirect keeps its query, the proxy reads it. */
function opens(address: string): string {
	const { pathname, search } = new URL(address, "https://titan.tf");
	const path = redirects.get(pathname) ?? pathname;
	return cleanAddress(path, search) ?? `${path}${search}`;
}

describe("the old addresses of the Steam trade bot", () => {
	test.each([
		// What the API sends staff today.
		[`${OLD}/trades?view=reversed`, "/problem-trades?view=reversed"],
		[`${OLD}/payouts`, "/withdrawals"],
		[OLD, ""],
		// Every other page and filter of before.
		[`${OLD}?status=stuck`, "?status=stuck"],
		[`${OLD}?filter=stuck`, "?filter=stuck"],
		[
			`${OLD}?q=76561198000000001&sort=oldest`,
			"?q=76561198000000001&sort=oldest",
		],
		[
			`${OLD}/payments?pq=a&refund=refunded`,
			"/received-items?pq=a&refund=refunded",
		],
		[
			`${OLD}/trades?user=${PLAYER}&view=reversed`,
			`/problem-trades?user=${PLAYER}&view=reversed`,
		],
		[`${OLD}/donations`, "/donations"],
		["/admin/commerce/withdrawals", "/withdrawal-rules"],
		["/admin/commerce/withdrawals?q=level", "/withdrawal-rules?q=level"],
		// The tabs before they had an address each (#1637).
		[`${OLD}?tab=orders`, ""],
		[`${OLD}?tab=payments&pq=a`, "/received-items?pq=a"],
		[`${OLD}?tab=trades&view=reversed`, "/problem-trades?view=reversed"],
		[`${OLD}?tab=donations`, "/donations"],
		[`${OLD}?tab=payouts`, "/withdrawals"],
	])("%s opens /admin/trade-bot%s", (from, to) => {
		const address = opens(from);
		expect(address).toBe(`/admin/trade-bot${to}`);
		expect(served(new URL(address, "https://titan.tf").pathname)).toBe(true);
	});

	test("no page is left at an old address, and every tab has a page", () => {
		const old = [...redirects.keys()].filter(
			(source) =>
				source.startsWith(OLD) || source === "/admin/commerce/withdrawals"
		);
		expect(old).toHaveLength(Object.keys(TRADE_BOT_PAGES).length);
		expect(old.filter(served)).toEqual([]);
		for (const { path } of Object.values(TRADE_BOT_PAGES)) {
			expect(served(path), path).toBe(true);
			expect(redirects.has(path), path).toBe(false);
		}
	});
});

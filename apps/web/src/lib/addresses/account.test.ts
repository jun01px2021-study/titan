/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { cleanAddress } from "@/lib/clean-addresses";
import { servedRoutes } from "@/lib/testing/app-routes";

const routes = servedRoutes();

/** Where an old address leads; a page serves it, in one step. */
function movedTo(address: string): string | null {
	const { pathname, search } = new URL(address, "https://titan.tf");
	const to = cleanAddress(pathname, search);
	if (to) {
		const next = new URL(to, "https://titan.tf");
		expect(cleanAddress(next.pathname, next.search)).toBeNull();
		expect(
			routes.some(({ pattern }) => pattern.test(next.pathname)),
			to
		).toBe(true);
	}
	return to;
}

describe("old account addresses (#1637)", () => {
	test.each([
		["/plus?tab=perks", "/plus/perks"],
		["/plus?tab=plan", "/plus/plan"],
		["/plus?tab=nope&ref=a", "/plus?ref=a"],
		["/bank?tab=trade&want=plus", "/bank/trade?want=plus"],
		["/bank?tab=trade", "/bank/trade"],
		["/bank?tab=sell", "/bank/convert"],
		["/bank?tab=withdraw", "/bank/withdraw"],
		["/bank?tab=tf2", "/bank/keys"],
		["/bank?tab=exppacks", "/bank/exp-packs"],
		["/bank?tab=overview", "/bank"],
		["/bank?tab=toString", "/bank"],
		["/support/report?type=bug&server=3", "/support/report/bug?server=3"],
		["/support/report?type=player", "/support/report/player"],
		["/support/report?type=nope", "/support/report"],
	])("%s leads to %s", (from, to) => {
		expect(movedTo(from)).toBe(to);
	});

	test("a contracts tab that was a kind or a view", () => {
		expect(movedTo("/contracts?view=pool&q=airblast")).toBe(
			"/contracts/daily?q=airblast"
		);
		expect(movedTo("/contracts/daily?view=pool")).toBe("/contracts/daily");
		expect(movedTo("/contracts?kind=quest")).toBe("/contracts/daily");
		expect(movedTo("/contracts?kind=challenge&sort=ending")).toBe(
			"/contracts/campaign?sort=ending"
		);
	});

	test("filters and hints stay in the query", () => {
		for (const address of [
			"/plus",
			"/bank",
			"/bank?want=plus",
			"/bank/trade?want=plus",
			"/contracts?kind=job,quest",
			"/contracts?sort=ending",
			"/contracts/daily?status=ready",
			"/contracts/bounties?kind=side",
			"/support/report",
		]) {
			expect(movedTo(address), address).toBeNull();
		}
	});
});

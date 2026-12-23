/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type { News, NewsSection } from "@hype/contracts/whats-new";
import { marksByHref } from "@hype/site/lib/nav-marks";

import { markOf } from "./nav-mark";
import { type NavItem, SIDEBAR_ITEMS } from "./sidebar-items";

const section = (id: NewsSection, count: number, claim = false) => ({
	at: "2026-12-23T00:00:00.000Z",
	claim,
	count,
	id,
	ids: [],
});

const marksFor = (...sections: News["sections"]) =>
	marksByHref({ off: [], sections }, 0);

const row = (id: string): NavItem => {
	const found = SIDEBAR_ITEMS.find((item) => item.id === id);
	if (!found) {
		throw new Error(`no row ${id}`);
	}
	return found;
};

describe("the sidebar's counters (#1559)", () => {
	test("Market counts orders and sales, the Trade Outpost its own trades", () => {
		const marks = marksFor(
			section("offers", 2),
			section("sold", 3),
			section("outpost", 1)
		);
		expect(markOf(row("market"), marks)).toEqual({ claim: false, count: 5 });
		expect(markOf(row("outpost"), marks)).toEqual({ claim: false, count: 1 });
		expect(markOf(row("shop"), marks)).toEqual({ claim: false, count: 0 });
	});

	test("Community carries the sum of the pages under it", () => {
		const marks = marksFor(section("events", 2, true));
		const community = row("community");
		expect(markOf(community, marks)).toEqual({ claim: true, count: 2 });
		const events = community.children?.find((page) => page.id === "events");
		expect(events && markOf(events, marks)).toEqual({ claim: true, count: 2 });
	});

	test("the launcher's own pages have none", () => {
		const marks = marksFor(section("shop", 4), section("supply", 1));
		expect(markOf(row("home"), marks).count).toBe(0);
	});

	test("the Shop counts the Supply Store under it, Inventory the reward tickets", () => {
		const marks = marksFor(
			section("shop", 4),
			section("supply", 1),
			section("tickets", 2)
		);
		expect(markOf(row("shop"), marks).count).toBe(5);
		const supply = row("shop").children?.find(
			(page) => page.id === "supply-store"
		);
		expect(supply && markOf(supply, marks).count).toBe(1);
		expect(markOf(row("inventory"), marks).count).toBe(2);
		expect(markOf(row("bank"), marks).count).toBe(0);
	});
});

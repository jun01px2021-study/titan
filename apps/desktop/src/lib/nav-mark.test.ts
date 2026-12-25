/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type { News, NewsSection } from "@hype/contracts/whats-new";
import { marksByHref } from "@hype/site/lib/nav-marks";
import { StoreIcon } from "lucide-react";

import { isCounted, markOf } from "./nav-mark";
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

const row = (site: string, children: NavItem[] = []): NavItem => ({
	children,
	icon: StoreIcon,
	id: site,
	label: site,
	site,
});

describe("the sidebar's counters (#1559)", () => {
	test("a row counts what is new on its page and on the rows under it", () => {
		const marks = marksFor(
			section("shop", 4),
			section("supply", 1),
			section("events", 2, true)
		);
		const supply = row("/supply");
		expect(markOf(supply, marks)).toMatchObject({
			claim: false,
			count: 1,
		});
		expect(markOf(row("/shop", [supply]), marks)).toMatchObject({
			claim: false,
			count: 5,
		});
		expect(markOf(row("/forum", [row("/events")]), marks)).toMatchObject({
			claim: true,
			count: 2,
		});
	});

	test("of the launcher's rows only Chat has a counter: the messages (#2034)", () => {
		const marks = marksFor(
			section("shop", 4),
			section("supply", 1),
			section("messages", 3)
		);
		expect(isCounted(row("/shop"))).toBe(true);
		for (const item of SIDEBAR_ITEMS) {
			expect(isCounted(item)).toBe(item.id === "chat");
			expect(markOf(item, marks).count).toBe(item.id === "chat" ? 3 : 0);
		}
	});
});

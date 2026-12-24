import { describe, expect, test } from "bun:test";

import { MAIN_TABS } from "./main-tabs";
import { isInSection, primaryNav } from "./nav";
import { NAV_ENTRIES } from "./nav-places";
import type { NavItem } from "./nav-types";

/** The rows that light up on a page. */
const lit = (pathname: string) =>
	[...NAV_ENTRIES]
		.filter(([, entry]) => !entry.external)
		.filter(([, entry]) =>
			isInSection(entry as NavItem, pathname, { role: "user" })
		)
		.map(([id]) => id);

describe("the community votes in the menus (#1923)", () => {
	test("they are a page of the Forum's row, your own votes under them", () => {
		const community = MAIN_TABS.find((tab) => tab.href === "/forum");
		const votes = community?.children?.find((c) => c.title === "Votes");
		expect(votes?.href as string | undefined).toBe("/forum/votes");
		expect(votes?.pages?.map((page): string => page.href)).toEqual([
			"/forum/votes/mine",
		]);
	});

	test("the Workshop keeps the votes on items only", () => {
		const workshop = primaryNav.find((item) => item.href === "/workshop");
		const hrefs = (workshop?.children ?? []).map((c): string => c.href);
		expect(hrefs.filter((href) => href.includes("/votes"))).toEqual([]);
		expect(hrefs).toContain("/workshop/balance");
	});

	test("a saved menu keeps the row: its id outlives the old address", () => {
		expect(NAV_ENTRIES.get("votes")?.href as string | undefined).toBe(
			"/forum/votes"
		);
	});

	test("a vote lights its own row, a thread lights the Forum's", () => {
		expect(lit("/forum/votes")).toEqual(["votes"]);
		expect(lit("/forum/votes/abc")).toEqual(["votes"]);
		expect(lit("/forum/votes/mine")).toEqual(["votes"]);
		expect(lit("/forum/thread/1")).toEqual(["forum"]);
	});
});

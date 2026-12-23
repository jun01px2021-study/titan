import { describe, expect, test } from "bun:test";
import { feedChoiceKey } from "@hype/contracts/feed-kinds";
import { FEED_SCOPES } from "@hype/contracts/news";

import { linkedChoice, narrowedChoice } from "./feed-choice";
import {
	feedTab,
	filtersFor,
	isFeedTab,
	TAB_SCOPE,
	tabAt,
	tabHref,
	tabsFor,
} from "./feed-tabs";

const OUT = { guild: undefined, signedIn: false };
const LONE = { guild: false, signedIn: true };
const MEMBER = { guild: true, signedIn: true };

describe("the home feed's tabs", () => {
	test("For You and the Guild tab need an account, Guild a guild", () => {
		expect(tabsFor(OUT)).toEqual(["trending", "recent"]);
		expect(tabsFor(LONE)).toEqual(["foryou", "trending", "recent"]);
		expect(tabsFor(MEMBER)).toEqual(["foryou", "trending", "recent", "guild"]);
	});

	test("every scope of the feed has a way to it", () => {
		const offered = [...tabsFor(MEMBER), ...filtersFor(true)];
		expect(new Set(offered.map((tab) => TAB_SCOPE[tab]))).toEqual(
			new Set(FEED_SCOPES)
		);
		expect(filtersFor(false)).toEqual(["recent", "players", "news"]);
	});

	test("an address without a tab, or with one you do not have", () => {
		expect(feedTab(null, MEMBER)).toBe("foryou");
		expect(feedTab(undefined, OUT)).toBe("trending");
		expect(feedTab("foryou", OUT)).toBe("trending");
		expect(feedTab("following", OUT)).toBe("trending");
		expect(feedTab("guild", LONE)).toBe("foryou");
		expect(feedTab("nonsense", MEMBER)).toBe("foryou");
		expect(feedTab(["recent", "news"], MEMBER)).toBe("foryou");
	});

	test("a tab you have is kept, the Guild tab while the guild loads too", () => {
		expect(feedTab("recent", OUT)).toBe("recent");
		expect(feedTab("news", OUT)).toBe("news");
		expect(feedTab("following", LONE)).toBe("following");
		expect(feedTab("guild", { guild: undefined, signedIn: true })).toBe(
			"guild"
		);
	});

	test("each tab has a page of its own, the first one the feed's", () => {
		expect(tabHref("foryou", true)).toBe("/");
		expect(tabHref("trending", true)).toBe("/feed/trending");
		expect(tabHref("trending", false)).toBe("/activity");
		expect(tabHref("recent", false)).toBe("/feed/recent");
	});

	test("the pages from before the filter show it as a filter", () => {
		const keys = filtersFor(true).map((tab) => {
			const choice = narrowedChoice(tab);
			return choice && feedChoiceKey(choice);
		});
		expect(keys).toEqual([null, "from=following", "show=user", "show=news"]);
		expect(tabsFor(MEMBER).map(narrowedChoice)).toEqual([
			null,
			null,
			null,
			null,
		]);
	});

	test("a link carries a filter, or none", () => {
		const choice = linkedChoice(new URLSearchParams("hide=casino&tab=recent"));
		expect(choice && feedChoiceKey(choice)).toBe("hide=casino");
		expect(linkedChoice(new URLSearchParams("tab=recent"))).toBeNull();
		expect(linkedChoice(new URLSearchParams("hide=nonsense"))).toBeNull();
	});

	test("the path names the tab", () => {
		expect(tabAt("/feed/recent")).toBe("recent");
		expect(tabAt("/")).toBeNull();
		expect(tabAt("/activity")).toBeNull();
		expect(tabAt("/feed/recent/more")).toBeNull();
		expect(isFeedTab("recent")).toBe(true);
		expect(isFeedTab("toString")).toBe(false);
		expect(isFeedTab(null)).toBe(false);
	});
});

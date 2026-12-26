import { describe, expect, test } from "bun:test";

import { feedAddress, feedPathOf, feedStart, feedTabOf } from "./feed-address";

describe("the feed's tab in the launcher's address", () => {
	const HERE = "http://localhost:1420/?mock=signed-in#feed";

	test("a tab's page is kept in the query, with the rest of it", () => {
		const recent = feedAddress(HERE, "/feed/recent?mock=signed-in");
		expect(recent).toBe("/?mock=signed-in&tab=recent#feed");
		expect(feedPathOf(new URL(recent, HERE).search)).toBe("/feed/recent");
	});

	test("the feed's own page names no tab", () => {
		const back = "http://localhost:1420/?mock=signed-in&tab=news#feed";
		expect(feedAddress(back, "/")).toBe("/?mock=signed-in#feed");
		expect(feedAddress(back, "/activity")).toBe("/?mock=signed-in#feed");
		expect(feedPathOf("?mock=signed-in")).toBe("/activity");
	});

	test("the tab it was left on is there after a restart", () => {
		expect(feedTabOf("/feed/recent?mock=signed-in")).toBe("recent");
		expect(feedTabOf("/")).toBeNull();
		expect(feedStart(HERE, "recent")).toBe("/?mock=signed-in&tab=recent#feed");
		expect(feedStart(HERE, null)).toBeNull();
		expect(feedStart(HERE, "?x")).toBeNull();
		const asked = "http://localhost:1420/?tab=news#feed";
		expect(feedStart(asked, "recent")).toBeNull();
	});

	test("a page's filter comes along and goes with it", () => {
		const shared = feedAddress(HERE, "/feed/recent?hide=casino&rarity=epic");
		expect(shared).toBe(
			"/?mock=signed-in&tab=recent&hide=casino&rarity=epic#feed"
		);
		const there = `http://localhost:1420${shared}`;
		expect(feedAddress(there, "/feed/recent?mock=signed-in")).toBe(
			"/?mock=signed-in&tab=recent#feed"
		);
		expect(feedAddress(HERE, "/feed/recent?other=1")).not.toContain("other");
	});
});

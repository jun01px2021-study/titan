import { describe, expect, test } from "bun:test";

import { feedAddress, feedPathOf } from "./feed-address";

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
});

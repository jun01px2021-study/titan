/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import {
	postEditHref,
	postName,
	postStatePath,
	publishEffect,
	UNPUBLISH_EFFECT,
} from "./post-words";

describe("blog wording", () => {
	test("names: the title", () => {
		expect(postName({ title: "Winter update" })).toBe("Winter update");
		expect(postName({ title: "" })).toBe("Untitled");
	});

	test("links go to the blog editor and its staff state route", () => {
		const id = "a".repeat(24);
		expect(postEditHref({ id })).toBe(`/blog/${id}/edit`);
		expect(postStatePath({ id })).toBe(`/api/social/staff/blog/${id}/state`);
	});

	test("the publish confirm says what players will see", () => {
		expect(publishEffect({ announced: false, publishedBefore: false })).toBe(
			"Publishing posts it to the feed and announces it. Players can read it right away."
		);
		const again = publishEffect({ announced: true, publishedBefore: true });
		expect(again).toContain("nothing new is posted there");
		expect(again).toContain("not announced again");
		expect(
			publishEffect({ announced: false, publishedBefore: true })
		).not.toContain("announced");
	});

	test("unpublish says there is no delete", () => {
		expect(UNPUBLISH_EFFECT).toContain("There is no delete");
	});
});

/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { NEWS_HREF, NEWS_TODO } from "@hype/contracts/whats-new";

import { hasRow, placeOfMark } from "./mark-places";

describe("the row that carries a mark (#1869)", () => {
	test("every section and every reason has a row to show on", () => {
		const pages = [
			...Object.values(NEWS_HREF),
			...Object.values(NEWS_TODO).map((reason) => reason.href),
		];
		expect(pages.filter((href) => !hasRow(placeOfMark(href)))).toEqual([]);
	});

	test("a page with its own row keeps its mark", () => {
		expect(placeOfMark("/contracts/market")).toBe("/contracts/market");
		expect(placeOfMark("/guilds")).toBe("/guilds");
		expect(placeOfMark("/arcade/farm")).toBe("/arcade/farm");
		expect(placeOfMark("/updates")).toBe("/updates");
		expect(placeOfMark("/forum/votes")).toBe("/forum/votes");
	});

	test("a page without one marks the row above it", () => {
		expect(placeOfMark("/contracts/daily")).toBe("/contracts");
		expect(placeOfMark("/dailies")).toBe("/contracts");
		expect(placeOfMark("/advent")).toBe("/events");
		expect(placeOfMark("/secret-santa")).toBe("/events");
	});
});

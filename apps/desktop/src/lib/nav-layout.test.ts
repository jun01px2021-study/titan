/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type { NavLayout } from "@hype/contracts/nav-layout";

import { newerLayout, parseNavLayout } from "./nav-layout";

const ITEMS = ["home", "content", "custom", "servers", "chat"];

const layout = (order: string[], hidden: string[] = []): NavLayout => ({
	sections: [{ hidden, id: "main", order }],
	updatedAt: "2026-12-01T00:00:00.000Z",
	version: 1,
});

describe("parseNavLayout", () => {
	test("accepts a layout and drops duplicate ids", () => {
		const parsed = parseNavLayout({
			extra: true,
			sections: [{ hidden: [], id: "main", order: ["chat", "chat", "home"] }],
			updatedAt: "2026-12-01T00:00:00.000Z",
			version: 1,
		});
		expect(parsed?.sections[0]?.order).toEqual(["chat", "home"]);
	});

	test("refuses anything else", () => {
		const ok = layout(["home"]);
		expect(parseNavLayout(null)).toBeNull();
		expect(parseNavLayout("x")).toBeNull();
		expect(parseNavLayout({ ...ok, version: 2 })).toBeNull();
		expect(parseNavLayout({ ...ok, updatedAt: "yesterday" })).toBeNull();
		expect(parseNavLayout(layout([""]))).toBeNull();
		expect(parseNavLayout(layout(["x".repeat(65)]))).toBeNull();
		expect(
			parseNavLayout(layout(Array.from({ length: 65 }, (_, i) => `p${i}`)))
		).toBeNull();
		expect(
			parseNavLayout({
				...ok,
				sections: Array.from({ length: 65 }, () => ok.sections[0]),
			})
		).toBeNull();
		expect(
			parseNavLayout({ ...ok, sections: [{ id: "main", order: [1] }] })
		).toBeNull();
	});
});

describe("the Supply Store's old main row (#1635)", () => {
	test("leaves the order of the main rows, stays hidden and stays in the account menu", () => {
		const parsed = (hidden: string[]) =>
			parseNavLayout(layout(["home", "supply", "chat"], hidden))?.sections[0];
		expect(parsed([])).toEqual({
			hidden: [],
			id: "main",
			order: ["home", "chat"],
		});
		expect(parsed(["supply"])?.hidden).toEqual(["supply-store"]);
		const moved = parseNavLayout({
			...layout(["home"]),
			sections: [{ hidden: [], id: "menu", order: ["menu.account", "supply"] }],
		});
		expect(moved?.sections[0]?.order).toEqual(["menu.account", "supply-store"]);
	});
});

describe("newerLayout", () => {
	const at = (updatedAt: string) => ({ ...layout(ITEMS), updatedAt });
	test("the copy saved last wins; a missing copy loses", () => {
		expect(newerLayout(null, null)).toBe("same");
		expect(newerLayout(at("2026-12-01T00:00:00Z"), null)).toBe("local");
		expect(newerLayout(null, at("2026-12-01T00:00:00Z"))).toBe("remote");
		expect(
			newerLayout(at("2026-12-02T00:00:00Z"), at("2026-12-01T00:00:00Z"))
		).toBe("local");
		expect(
			newerLayout(at("2026-12-01T00:00:00Z"), at("2026-12-02T00:00:00Z"))
		).toBe("remote");
		expect(
			newerLayout(at("2026-12-01T00:00:00Z"), at("2026-12-01T00:00:00.000Z"))
		).toBe("same");
	});
});

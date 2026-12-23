/// <reference types="bun" />
// The style picker (#1678): only for the owner of a copy that offers a style.
import { describe, expect, test } from "bun:test";

import type { InventoryRow } from "@/components/inventory/types";
import {
	allSwitches,
	renderWithSwitches,
} from "@/lib/testing/render-with-switches";

import { StylePicker } from "./style-picker";

const GROUP = 'role="radiogroup"';
const ON = 'aria-checked="true"';
const OFF = 'aria-checked="false"';

const TITLE: InventoryRow = {
	count: 1,
	description: "",
	favourite: false,
	function: "sweep 7 FF6A88 FFD166 7CF2B0",
	id: "6b17c15cc0fdef37b62cd289",
	image: "",
	itemId: "6b17c15cc0fdef37b62cd290",
	legacyId: 7,
	limited: false,
	name: "Title: Architect",
	price: 0,
	quality: "Rare",
	sale: 0,
	styles: { level: 5, offered: ["level", "still"], picked: [] },
	type: "Player Title",
};

const draw = (over: Partial<InventoryRow> = {}, owned = true): string =>
	renderWithSwitches(
		<StylePicker item={{ ...TITLE, ...over }} owned={owned} />,
		allSwitches(true)
	);

/** Where each of `parts` first stands in `html`, all of them present. */
const places = (html: string, parts: string[]): number[] => {
	for (const part of parts) {
		expect(html).toContain(part);
	}
	return parts.map((part) => html.indexOf(part));
};

describe("who sees the picker", () => {
	test("the owner of a copy that offers a style", () => {
		const html = draw();
		expect(html.split(GROUP)).toHaveLength(3);
		expect(html).toContain("Level hidden");
		expect(html).toContain("Still colours");
		expect(html).not.toContain("No effect");
	});

	test("nobody else, and nobody for a copy without one", () => {
		expect(draw({}, false)).toBe("");
		expect(draw({ styles: null })).toBe("");
		expect(draw({ styles: { level: 5, offered: [], picked: ["level"] } })).toBe(
			""
		);
	});

	test("not while the copy is a present", () => {
		const wrap = { at: "2026-12-20T00:00:00.000Z", by: null, self: true };
		expect(draw({ wrap })).toBe("");
	});
});

describe("a choice", () => {
	const level = { level: 5, offered: ["level" as const] };

	test("lists the default first, and it is on until the owner picks", () => {
		const order = places(draw({ styles: { ...level, picked: [] } }), [
			ON,
			"Level hidden",
			OFF,
			"Show level",
		]);
		expect(order).toEqual([...order].sort((a, b) => a - b));
	});

	test("shows the picked look as chosen", () => {
		const order = places(draw({ styles: { ...level, picked: ["level"] } }), [
			OFF,
			"Level hidden",
			ON,
			"Show level",
		]);
		expect(order).toEqual([...order].sort((a, b) => a - b));
	});
});

describe("the preview", () => {
	const all = { level: 5, offered: ["level" as const, "still" as const] };

	test("draws the title beside the name, as it is worn", () => {
		const html = draw();
		expect(html).toContain(">You</span>");
		expect(html).toContain("data-title-gradient");
		expect(html).not.toContain("Lv 5");
	});

	test("with the level and still colours", () => {
		const html = draw({ styles: { ...all, picked: ["level", "still"] } });
		expect(html).toContain("Architect Lv 5");
		expect(html).not.toContain("data-title-gradient");
	});

	test("draws a medal by its name", () => {
		const html = draw({
			function: "medal:career-2-1",
			name: "Career Medal",
			styles: { level: 60, offered: ["level"], picked: ["level"] },
			type: "Medal",
		});
		expect(html).toContain("Career Medal Lv 60");
		expect(html).not.toContain(">You</span>");
	});
});

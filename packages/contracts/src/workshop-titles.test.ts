// The title kinds of the Item Designer: the words follow the game's plain
// text rules, and the colour is one that reads or a gradient of such colours.
import { describe, expect, test } from "bun:test";

import { TITLE_ITEM_TYPE } from "./player-titles";
import { itemFunctionFormat, itemKindOf } from "./staff-item-kinds";
import { designerKind, designFunction } from "./workshop-designer";
import {
	titleItemName,
	titleLook,
	titleProblem,
	titleProblemText,
} from "./workshop-titles";

const title = designerKind("title");
const building = designerKind("building-title");

describe("the words of a title", () => {
	test("plain text of up to 24 characters, no staff words", () => {
		expect(titleProblem(title, "Rocket Man")).toBeNull();
		expect(titleProblem(title, "x".repeat(24))).toBeNull();
		expect(titleProblem(title, "x".repeat(25))).toBe("too-long");
		expect(titleProblemText(title, "too-long")).toBe(
			"Use at most 24 characters."
		);
		expect(titleProblem(building, "")).toBe("empty");
		expect(titleProblem(building, "Admin")).toBe("blocked");
		expect(titleProblem(title, "<b>Hi</b>")).toBe("markup");
	});

	test("the item is named after them", () => {
		expect(titleItemName(title, "Rocket Man")).toBe("Title: Rocket Man");
		expect(titleItemName(building, "Do Not Sap")).toBe(
			"Building Title: Do Not Sap"
		);
	});
});

describe("the colour of a title", () => {
	const GRADIENT = "sweep 7 9EFFEF D1FFD6";

	test("one colour, or a gradient on a Title", () => {
		expect(titleLook(title, { color: "4BDEFF" })).toEqual({
			color: "4bdeff",
			gradient: "",
			problem: null,
		});
		expect(titleLook(title, { gradient: "sweep 7 9effef d1ffd6" })).toEqual({
			color: "9effef",
			gradient: GRADIENT,
			problem: null,
		});
	});

	test("nothing too dark to read, and one colour on a Building Title", () => {
		expect(titleLook(title, {}).problem).toBe("missing");
		expect(titleLook(title, { color: "123456" }).problem).toBe("dark");
		expect(
			titleLook(title, { gradient: "pulse 4 9EFFEF 123456" }).problem
		).toBe("dark");
		expect(titleLook(building, { gradient: GRADIENT }).problem).toBe("missing");
	});

	test("the item's function is one the staff item editor reads", () => {
		for (const values of [{ color: "4bdeff" }, { gradient: GRADIENT }]) {
			const fn = designFunction(title, values);
			expect(
				itemFunctionFormat(itemKindOf(TITLE_ITEM_TYPE, fn))?.test(fn)
			).toBe(true);
		}
		const fn = designFunction(building, { color: "ffd700" });
		expect(itemFunctionFormat(itemKindOf("Building Title", fn))?.test(fn)).toBe(
			true
		);
	});
});

// The limits of a resized title (#1676): what a player may pick, what is drawn
// whatever is stored, and which items the Title Resizer and its targets are.
import { describe, expect, test } from "bun:test";

import {
	isResizableItemType,
	isTitleResizer,
	parseTitleSize,
	shownTitleSize,
	TITLE_RESIZER_FUNCTION,
	TITLE_RESIZER_TYPE,
	TITLE_SIZE_MAX,
	TITLE_SIZE_MIN,
	TITLE_SIZE_NORMAL,
	TITLE_SIZE_STEP,
	titleSizeLine,
} from "./title-size";

describe("title size (#1676)", () => {
	test("takes every step between the limits except the normal size", () => {
		for (let p = TITLE_SIZE_MIN; p <= TITLE_SIZE_MAX; p += TITLE_SIZE_STEP) {
			expect(parseTitleSize(p)).toBe(p === TITLE_SIZE_NORMAL ? null : p);
		}
	});

	test("refuses a size past a limit, between steps or that is no number", () => {
		for (const bad of [70, 155, 0, -100, 500, 101, 112.5, Number.NaN, "125"]) {
			expect(parseTitleSize(bad)).toBeNull();
		}
		expect(parseTitleSize(null)).toBeNull();
	});

	test("draws whatever is stored inside the limits", () => {
		expect(shownTitleSize(125)).toBe(125);
		expect(shownTitleSize(10)).toBe(TITLE_SIZE_MIN);
		expect(shownTitleSize(1000)).toBe(TITLE_SIZE_MAX);
		expect(shownTitleSize(null)).toBe(TITLE_SIZE_NORMAL);
		expect(shownTitleSize(Number.POSITIVE_INFINITY)).toBe(TITLE_SIZE_NORMAL);
		expect(titleSizeLine(125)).toBe("Title Size: 125%");
	});

	test("knows the tool and its targets", () => {
		const tool = { function: TITLE_RESIZER_FUNCTION, type: TITLE_RESIZER_TYPE };
		expect(isTitleResizer(tool)).toBe(true);
		expect(isTitleResizer({ ...tool, function: "custom" })).toBe(false);
		expect(isTitleResizer({ ...tool, type: "Paint Can" })).toBe(false);
		expect(isResizableItemType("Player Title")).toBe(true);
		for (const type of ["Name Tag", "Building Title", "Hud Title", "", null]) {
			expect(isResizableItemType(type)).toBe(false);
		}
	});
});

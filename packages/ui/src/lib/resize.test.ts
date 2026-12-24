/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import {
	CHAT_LIST_LIMITS,
	clampWidth,
	dragWidth,
	paneMaxFor,
	paneWidthCss,
	parsePaneWidth,
	RESIZE_STEP,
	widthForKey,
} from "./resize";

const at = (width: number, max = 420) => ({ max, min: 200, width });

describe("clampWidth", () => {
	test("holds the width between the limits, in whole pixels", () => {
		expect(clampWidth(100, at(0))).toBe(200);
		expect(clampWidth(900, at(0))).toBe(420);
		expect(clampWidth(250.6, at(0))).toBe(251);
	});

	test("the minimum wins where there is no room", () => {
		expect(clampWidth(300, { max: 150, min: 200 })).toBe(200);
	});
});

describe("widthForKey", () => {
	test("arrows step by 16 px, 64 px with Shift, within the limits", () => {
		expect(widthForKey("ArrowRight", false, at(240))).toBe(240 + RESIZE_STEP);
		expect(widthForKey("ArrowLeft", true, at(300))).toBe(300 - RESIZE_STEP * 4);
		expect(widthForKey("ArrowLeft", false, at(205))).toBe(200);
		expect(widthForKey("ArrowRight", false, at(410))).toBe(420);
	});

	test("Home and End jump to the limits, Enter resets", () => {
		expect(widthForKey("Home", false, at(300))).toBe(200);
		expect(widthForKey("End", false, at(300, 360))).toBe(360);
		expect(widthForKey("Enter", false, at(300))).toBe("reset");
	});

	test("other keys are left alone", () => {
		expect(widthForKey("a", false, at(300))).toBeNull();
		expect(widthForKey("Tab", false, at(300))).toBeNull();
	});
});

describe("a pane that closes to its icons", () => {
	const rail = (width: number) => ({ closed: 64, max: 400, min: 200, width });

	test("closes once the pointer is past half way, and opens the same way", () => {
		expect(dragWidth(190, rail(240))).toBe(200);
		expect(dragWidth(133, rail(240))).toBe(200);
		expect(dragWidth(131, rail(240))).toBe(64);
		expect(dragWidth(-40, rail(240))).toBe(64);
		expect(dragWidth(140, rail(64))).toBe(200);
		expect(dragWidth(900, rail(240))).toBe(400);
	});

	test("a pane without a closed width stops at its narrowest", () => {
		expect(dragWidth(10, at(240))).toBe(200);
	});

	test("the arrows close it from its narrowest and open it again", () => {
		expect(widthForKey("ArrowLeft", false, rail(210))).toBe(200);
		expect(widthForKey("ArrowLeft", false, rail(200))).toBe(64);
		expect(widthForKey("ArrowLeft", false, rail(64))).toBe(64);
		expect(widthForKey("ArrowRight", false, rail(64))).toBe(200);
	});
});

describe("the chat's channel list", () => {
	test("never takes more than its share of the row", () => {
		expect(paneMaxFor(1600, CHAT_LIST_LIMITS)).toBe(560);
		expect(paneMaxFor(800, CHAT_LIST_LIMITS)).toBe(440);
		expect(paneMaxFor(300, CHAT_LIST_LIMITS)).toBe(260);
	});

	test("the CSS width follows the row by itself", () => {
		expect(paneWidthCss(420, CHAT_LIST_LIMITS)).toBe(
			"clamp(260px, 420px, 55%)"
		);
		expect(paneWidthCss(9000, CHAT_LIST_LIMITS)).toBe(
			"clamp(260px, 560px, 55%)"
		);
		expect(paneWidthCss(420, CHAT_LIST_LIMITS, "vw")).toBe(
			"clamp(260px, 420px, 55vw)"
		);
	});
});

describe("parsePaneWidth", () => {
	test("reads a saved width, held to the limits", () => {
		expect(parsePaneWidth("412", CHAT_LIST_LIMITS)).toBe(412);
		expect(parsePaneWidth("5", CHAT_LIST_LIMITS)).toBe(260);
		expect(parsePaneWidth("99999", CHAT_LIST_LIMITS)).toBe(560);
	});

	test("anything else is the default width", () => {
		for (const saved of [
			undefined,
			null,
			"",
			"wide",
			"-300",
			"300px",
			"1e3",
			"300;x",
		]) {
			expect(parsePaneWidth(saved, CHAT_LIST_LIMITS)).toBeNull();
		}
	});
});

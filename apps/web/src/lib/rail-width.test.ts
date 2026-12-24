/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import {
	isRailClosed,
	RAIL_LIMITS,
	railWidth,
	railWidthCss,
} from "./rail-width";

describe("the sidebar's saved width", () => {
	test("is kept for a year on every page", () => {
		expect(railWidth.write(320)).toBe(
			"titan-rail-width=320; path=/; max-age=31536000; samesite=lax"
		);
		expect(railWidth.write(null)).toBe(
			"titan-rail-width=; path=/; max-age=0; samesite=lax"
		);
	});

	test("is not mixed up with the kept-open cookie", () => {
		expect(railWidth.widthIn("titan-rail-open=1; titan-rail-width=320")).toBe(
			320
		);
		expect(railWidth.widthIn("titan-rail-open=1")).toBeNull();
	});

	test("is held to the limits, also in a smaller window", () => {
		expect(railWidth.parse("5000")).toBe(RAIL_LIMITS.max);
		expect(railWidth.parse("12")).toBe(RAIL_LIMITS.min);
		expect(railWidth.parse("wide")).toBeNull();
		expect(railWidthCss(320)).toBe("clamp(208px, 320px, 40vw)");
	});

	test("under the narrowest it is the icon column", () => {
		expect(isRailClosed(64)).toBe(true);
		expect(isRailClosed(RAIL_LIMITS.min)).toBe(false);
	});
});

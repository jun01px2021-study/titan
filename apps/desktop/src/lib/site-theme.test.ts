/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import type { OwnTheme } from "@hype/contracts/theme-look";

import { readOwnStyle, siteThemeOf } from "./site-theme";

describe("the site theme of the account (#1784)", () => {
	test("the worn one", () => {
		expect(siteThemeOf({ flair: { siteTheme: "site-mann-co" } })).toBe(
			"mann-co"
		);
	});

	test("the player's own design (#1947)", () => {
		const siteOwn = { id: "design-1", look: {} } as unknown as OwnTheme;
		expect(siteThemeOf({ flair: { siteOwn, siteTheme: "site-own" } })).toBe(
			"own"
		);
		// Titan+ ended: the item stands there without the design.
		expect(siteThemeOf({ flair: { siteTheme: "site-own" } })).toBeNull();
	});

	test("the kept colours are only an own design's", () => {
		expect(
			readOwnStyle('{"--mine-sheet":"90%","--background":"red","--mine-x":1}')
		).toEqual({ "--mine-sheet": "90%" });
		for (const kept of [null, "", "{", "null", "7", "{}"]) {
			expect(readOwnStyle(kept)).toBeNull();
		}
	});

	test("none signed out, without one, and for one this version lacks", () => {
		expect(siteThemeOf(null)).toBeNull();
		expect(siteThemeOf({})).toBeNull();
		expect(siteThemeOf({ flair: { hat: "hat-party" } })).toBeNull();
		expect(siteThemeOf({ flair: { siteTheme: "site-new" } })).toBeNull();
	});

	test("unknown while the account is", () => {
		expect(siteThemeOf(undefined)).toBeUndefined();
	});
});

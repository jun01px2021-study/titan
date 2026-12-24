/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { siteThemeOf } from "./site-theme";

describe("the site theme of the account (#1784)", () => {
	test("the worn one", () => {
		expect(siteThemeOf({ flair: { siteTheme: "site-mann-co" } })).toBe(
			"mann-co"
		);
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

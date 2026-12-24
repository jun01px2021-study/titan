/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import {
	OWN_SITE_THEME,
	OWN_SITE_THEME_ITEM,
	parseSiteTheme,
	parseWornSiteTheme,
	SITE_THEMES,
	type SiteTheme,
	siteThemeOfItem,
} from "./site-themes";

/** Lower case words with a dash between them. */
const PLAIN_ID = /^[a-z]+(?:-[a-z]+)*$/;
const ALL: readonly SiteTheme[] = SITE_THEMES;

describe("site themes (#1784)", () => {
	test("every id is one of a kind and fits an attribute", () => {
		const ids = ALL.map((theme) => theme.id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const id of ids) {
			expect(id).toMatch(PLAIN_ID);
		}
	});

	test("a theme without its full art is not launched", () => {
		const early = ALL.filter(
			(theme) => theme.launched && theme.art !== "full"
		).map((theme) => theme.id);
		expect(early).toEqual([]);
	});

	test("only a launched theme is read", () => {
		const themes = ALL.map((theme) => ({
			...theme,
			launched: theme.id === "mann-co",
		}));
		expect(parseSiteTheme("mann-co", themes)).toBe("mann-co");
		expect(parseSiteTheme("drawing-board", themes)).toBeNull();
	});

	test("nothing, and a name we do not know, is no theme", () => {
		for (const value of [undefined, null, "", "MANN-CO", "toString"]) {
			expect(parseSiteTheme(value)).toBeNull();
		}
	});

	test("a member's own design is worn like one, never listed (#1947)", () => {
		expect(ALL.some(({ id }) => id === OWN_SITE_THEME)).toBe(false);
		expect(parseSiteTheme(OWN_SITE_THEME)).toBeNull();
		expect(siteThemeOfItem(OWN_SITE_THEME_ITEM)).toBeNull();
		expect(parseWornSiteTheme(OWN_SITE_THEME)).toBe(OWN_SITE_THEME);
		expect(parseWornSiteTheme("mann-co")).toBe("mann-co");
		expect(parseWornSiteTheme("toString")).toBeNull();
	});
});

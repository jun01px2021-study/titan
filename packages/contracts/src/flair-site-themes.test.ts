import { describe, expect, test } from "bun:test";

import {
	findFlairItem,
	flairPriceCents,
	SITE_THEME_FLAIR,
	themeBundleCents,
} from "./flair-catalog";
import { flairBlurb } from "./flair-words";
import { SITE_FLAIR_IDS } from "./site-items";
import {
	SITE_THEMES,
	type SiteTheme,
	siteThemeItemId,
	siteThemeOfItem,
} from "./site-themes";

const ALL: readonly SiteTheme[] = SITE_THEMES;

describe("site themes as items (#1784)", () => {
	test("every launched theme is an item, and no other is", () => {
		const launched = SITE_THEMES.filter((theme: SiteTheme) => theme.launched);
		expect(SITE_THEME_FLAIR.map(({ id }) => id)).toEqual(
			launched.map(({ id }) => siteThemeItemId(id))
		);
		for (const { id, launched: out } of SITE_THEMES as readonly SiteTheme[]) {
			expect(SITE_FLAIR_IDS.includes(`site-${id}`)).toBe(out);
		}
	});

	test("an item leads to its theme, anything else to none", () => {
		for (const theme of SITE_THEMES) {
			const { launched }: SiteTheme = theme;
			expect(siteThemeOfItem(siteThemeItemId(theme.id))).toBe(
				launched ? theme.id : null
			);
		}
		for (const id of [null, undefined, "", "mann-co", "site-", "hat-party"]) {
			expect(siteThemeOfItem(id)).toBeNull();
		}
	});

	test("it has the theme's name, rarity and price, and words of its own", () => {
		for (const { animated, id, launched, name, quality } of ALL) {
			const item = findFlairItem(`site-${id}`);
			if (!launched) {
				expect(item).toBeUndefined();
				continue;
			}
			expect(item).toMatchObject({
				animated,
				kind: "siteTheme",
				name,
				quality,
			});
			expect(item && flairPriceCents(item)).toBe(themeBundleCents(quality));
			expect(item && flairBlurb(item).length).toBeGreaterThan(20);
		}
	});
});

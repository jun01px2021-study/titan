/// <reference types="bun" />
// Site items (#933): everything a player wears on the site is a store item,
// bought or earned (#438). Only the medals, read from the roster, are none.
// The ids never collide or move.
import { describe, expect, test } from "bun:test";

import {
	FLAIR,
	findFlairItem,
	flairPriceCents,
	LEGACY_BADGE_TITAN2,
} from "./flair-catalog";
import { SHOP_CATEGORIES } from "./shop-categories";
import {
	SITE_FLAIR_IDS,
	SITE_ITEM_KINDS,
	SITE_ITEM_TYPE,
	SITE_THEME_TYPE,
	SITE_WARDROBE_IDS,
	type SiteItemRef,
	siteFlairImage,
	siteFlairOfImage,
	siteItemFunction,
	siteItemLegacyId,
	siteItemOfFunction,
	siteItemOfLegacyId,
} from "./site-items";
import { WARDROBE } from "./wardrobe-catalog";

const ALL: SiteItemRef[] = [
	...SITE_FLAIR_IDS.map((id) => ({ id, source: "flair" as const })),
	...SITE_WARDROBE_IDS.map((id) => ({ id, source: "wardrobe" as const })),
];

describe("site items", () => {
	test("list every Flair item but the medals", () => {
		const listed = FLAIR.filter((i) => i.kind !== "badge");
		expect([...SITE_FLAIR_IDS].sort()).toEqual(listed.map((i) => i.id).sort());
	});
	test("list every Wardrobe cosmetic", () => {
		expect([...SITE_WARDROBE_IDS].sort()).toEqual(
			WARDROBE.map((i) => i.id).sort()
		);
	});
	test("every kind that is sold has a chip", () => {
		const kinds = new Set<string>([
			...FLAIR.filter((i) => flairPriceCents(i) !== null).map((i) => i.kind),
			...WARDROBE.map((i) => i.kind),
		]);
		expect([...kinds].sort()).toEqual([...SITE_ITEM_KINDS].sort());
	});
	test("each has its own legacy id, and it leads back", () => {
		const ids = ALL.map(siteItemLegacyId);
		expect(new Set(ids).size).toBe(ALL.length);
		for (const ref of ALL) {
			expect(siteItemOfLegacyId(siteItemLegacyId(ref))).toEqual(ref);
			expect(siteItemOfFunction(siteItemFunction(ref))).toEqual(ref);
		}
	});
	test("ids given out once stay where they are", () => {
		expect(siteItemLegacyId({ id: "hat-party", source: "flair" })).toBe(4300);
		expect(siteItemLegacyId({ id: "stance-1", source: "wardrobe" })).toBe(4500);
		expect(siteItemLegacyId({ id: "hat-santa-2026", source: "flair" })).toBe(
			4300 + SITE_FLAIR_IDS.indexOf("name-mono") + 1
		);
		expect(siteItemLegacyId({ id: "theme-badlands", source: "flair" })).toBe(
			4357
		);
		expect(SITE_FLAIR_IDS.length).toBeLessThan(200);
	});
	test("a medal or unknown item has none", () => {
		const medal = LEGACY_BADGE_TITAN2;
		expect(findFlairItem(medal)).toBeDefined();
		expect(siteItemLegacyId({ id: medal, source: "flair" })).toBeNull();
		expect(siteItemOfFunction(`Site_Flair:${medal}`)).toBeNull();
		expect(siteItemOfFunction("Item_PartyPopper")).toBeNull();
		expect(siteItemOfFunction(null)).toBeNull();
		expect(siteItemOfLegacyId(3990)).toBeNull();
		expect(siteItemOfLegacyId(null)).toBeNull();
	});
	test("a Flair picture names its look, also behind a site address", () => {
		for (const id of SITE_FLAIR_IDS) {
			expect(siteFlairOfImage(siteFlairImage(id))).toBe(id);
		}
		const full = `https://titan.tf${siteFlairImage("hat-party")}`;
		expect(siteFlairOfImage(full)).toBe("hat-party");
		expect(siteFlairOfImage(`/site-look/${LEGACY_BADGE_TITAN2}`)).toBeNull();
		expect(siteFlairOfImage("/wardrobe/pose-1.webp")).toBeNull();
		expect(siteFlairOfImage(null)).toBeNull();
	});
	test("are a category of the shop", () => {
		expect(SHOP_CATEGORIES).toContain(SITE_ITEM_TYPE);
		expect(SHOP_CATEGORIES).toContain(SITE_THEME_TYPE);
	});
});

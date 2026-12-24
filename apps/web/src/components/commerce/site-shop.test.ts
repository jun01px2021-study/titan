/// <reference types="bun" />
// Site look items in the shop (#1140): every item the Loadout shows a price
// for has a shop entry at that price, and nothing earned is sold.
import { describe, expect, test } from "bun:test";
import { FLAIR, flairPriceCents } from "@hype/contracts/flair-catalog";
import { isLookalike } from "@hype/contracts/pose-lookalikes";
import { priceCents, WARDROBE } from "@hype/contracts/wardrobe-catalog";

import { lookItemId } from "./shop-filters";
import {
	chipOfKind,
	findSiteShopItem,
	POSE_CHIPS,
	pickSiteShopGroup,
	SITE_PERK_ITEMS,
	SITE_PERK_TITLES,
	SITE_SHOP_ITEMS,
	searchSiteShop,
	siteShopGroups,
	siteShopRef,
} from "./site-shop";

describe("site look items in the shop", () => {
	test("every Flair item with a price has an entry at that price", () => {
		const priced = FLAIR.filter((i) => flairPriceCents(i) !== null);
		expect(priced.length).toBeGreaterThan(0);
		for (const item of priced) {
			const entry = findSiteShopItem(siteShopRef("flair", item.id));
			expect(entry?.priceCents).toBe(flairPriceCents(item) ?? -1);
			// Its link opens the shop item of that look (#1335).
			expect(lookItemId(entry?.ref ?? null)).not.toBeNull();
		}
	});
	test("every Wardrobe item has an entry at its catalogue price, a lookalike none", () => {
		for (const item of WARDROBE) {
			const entry = findSiteShopItem(siteShopRef("wardrobe", item.id));
			expect(entry?.priceCents).toBe(
				isLookalike(item.id) ? undefined : priceCents(item)
			);
		}
	});
	test("no earned, season, event, birthday or medal item is sold", () => {
		for (const entry of SITE_SHOP_ITEMS) {
			if (entry.source !== "flair") {
				continue;
			}
			expect(entry.flair.source.kind).toBe("shop");
			expect(entry.flair.season).toBeUndefined();
			expect(entry.flair.event).toBeUndefined();
			expect(entry.flair.birthday).toBeUndefined();
		}
		for (const item of FLAIR.filter((i) => flairPriceCents(i) === null)) {
			expect(findSiteShopItem(siteShopRef("flair", item.id))).toBeUndefined();
		}
	});
	test("refs are unique and every credit price is positive", () => {
		const refs = SITE_SHOP_ITEMS.map((i) => i.ref);
		expect(new Set(refs).size).toBe(refs.length);
		for (const entry of SITE_SHOP_ITEMS) {
			if (entry.source === "plus") {
				expect(entry.priceCents).toBeUndefined();
			} else {
				expect(entry.priceCents).toBeGreaterThan(0);
			}
		}
	});
	test("every Titan+ perk set in the Loadout's Website part is listed (#933)", () => {
		const perks = SITE_SHOP_ITEMS.filter((i) => i.source === "plus");
		expect(perks.map((i) => i.name)).toEqual(
			expect.arrayContaining([...SITE_PERK_TITLES])
		);
		expect(perks).toHaveLength(SITE_PERK_TITLES.length);
		expect(findSiteShopItem("plus:name-color")?.name).toBe("Name color");
		const found = searchSiteShop("trails", SITE_PERK_ITEMS);
		expect(found.map((i) => i.ref)).toEqual(["plus:trails"]);
	});
	test("there is a chip per kind and a chip shows only its kind", () => {
		const groups = siteShopGroups(SITE_SHOP_ITEMS);
		const ids = groups.map((g) => g.id);
		expect(new Set(ids).size).toBe(ids.length);
		expect(ids).toEqual(expect.arrayContaining(["hat", "pose", "plus"]));
		// Whole looks lead, the perks that are not sold end the row (#1781).
		expect(groups[0]).toEqual({ id: "theme", label: "Profile themes" });
		expect(groups.at(-1)).toEqual({ id: "plus", label: "Titan+" });
		const all = [...SITE_SHOP_ITEMS];
		const hats = pickSiteShopGroup(all, "hat");
		expect(hats.group).toBe("hat");
		expect(hats.items.length).toBeGreaterThan(0);
		expect(hats.items.every((i) => i.group === "hat")).toBe(true);
		const unknown = pickSiteShopGroup(all, "no-such-kind");
		expect(unknown.group).toBeNull();
		expect(unknown.items).toHaveLength(all.length);
		const noChips = pickSiteShopGroup(all, "hat", false);
		expect(noChips.groups).toEqual([]);
		expect(noChips.items).toHaveLength(all.length);
	});
	test("one Poses chip has the still and the moving ones (#1968)", () => {
		const { items } = pickSiteShopGroup(SITE_SHOP_ITEMS, "pose");
		const kinds = items.map((i) => i.source === "wardrobe" && i.wardrobe.kind);
		expect([...new Set(kinds)]).toEqual(["stance", "taunt", "avatar"]);
		expect(new Set(items.map((i) => i.priceCents))).toEqual(
			new Set([1800, 6000])
		);
		expect(POSE_CHIPS).toEqual([
			{ id: "still", label: "Still · $18.00 credits" },
			{ id: "moving", label: "Moving · $60.00 credits" },
		]);
		expect(["still", "moving", "pose", "hat", null].map(chipOfKind)).toEqual([
			"pose",
			"pose",
			"pose",
			"hat",
			null,
		]);
	});
	test("an unknown or empty ref is no entry", () => {
		expect(findSiteShopItem("flair:no-such-item")).toBeUndefined();
		expect(findSiteShopItem(null)).toBeUndefined();
		expect(findSiteShopItem("")).toBeUndefined();
	});
	test("search finds items by name and kind, any case", () => {
		expect(searchSiteShop("kazotsky").map((i) => i.id)).toEqual([
			"taunt-kazotsky",
		]);
		const unusual = searchSiteShop("UNUSUAL");
		expect(unusual.length).toBeGreaterThan(0);
		expect(
			unusual.every((i) => i.kindLabel.toLowerCase().includes("unusual"))
		).toBe(true);
		const backdrops = searchSiteShop("backdrop");
		expect(backdrops.length).toBeGreaterThan(0);
		expect(searchSiteShop("")).toHaveLength(SITE_SHOP_ITEMS.length);
		expect(searchSiteShop("zzzz no such item")).toEqual([]);
	});
});

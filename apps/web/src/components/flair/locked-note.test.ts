/// <reference types="bun" />
// The Loadout's locked tiles (#1140): an item sold for credits opens its own
// shop item in the picker (#1525); an earned one says how to earn it.
import { describe, expect, test } from "bun:test";
import { FLAIR, flairPriceCents } from "@hype/contracts/flair-catalog";
import { isLookalike } from "@hype/contracts/pose-lookalikes";
import { siteItemOfLegacyId } from "@hype/contracts/site-items";
import { WARDROBE } from "@hype/contracts/wardrobe-catalog";

import { findSiteShopItem, siteShopRef } from "@/components/commerce/site-shop";

import { flairLockedNote, type LockedNote, wardrobeNote } from "./locked-note";

/** The shop entry of the item a note sells, if it sells one. */
const entryOf = ({ itemId }: LockedNote) => {
	const sold = siteItemOfLegacyId(itemId ? Number(itemId) : null);
	return sold ? findSiteShopItem(siteShopRef(sold.source, sold.id)) : undefined;
};

describe("locked tile notes", () => {
	test("a Flair item for sale opens its own shop item", () => {
		const sold = FLAIR.filter((i) => flairPriceCents(i) !== null);
		expect(sold.length).toBeGreaterThan(0);
		for (const item of sold) {
			const note = flairLockedNote(item);
			expect(note.text).toContain("Sold in the Shop for");
			expect(note.href).toBeUndefined();
			const entry = entryOf(note);
			expect(entry?.id).toBe(item.id);
			expect(entry?.priceCents).toBe(flairPriceCents(item) ?? -1);
		}
	});
	test("an earned Flair item says how to earn it, with no button", () => {
		const earned = FLAIR.filter((i) => flairPriceCents(i) === null);
		expect(earned.length).toBeGreaterThan(0);
		for (const item of earned) {
			const note = flairLockedNote(item);
			expect(note.text.length).toBeGreaterThan(0);
			expect(note.text).not.toContain("Shop");
			expect(note.href).toBeUndefined();
			expect(note.itemId).toBeUndefined();
		}
	});
	test("a Wardrobe item opens its shop item until owned", () => {
		const sold = WARDROBE.filter(({ id }) => !isLookalike(id));
		expect(sold.length).toBeGreaterThan(0);
		for (const item of sold) {
			const locked = wardrobeNote(item);
			expect(locked.href).toBeUndefined();
			expect(entryOf(locked)?.id).toBe(item.id);
		}
	});
	test("a pose that looks like another one says it is not sold any more", () => {
		const left = WARDROBE.filter(({ id }) => isLookalike(id));
		expect(left.length).toBeGreaterThan(0);
		for (const item of left) {
			const note = wardrobeNote(item);
			expect(note.text).toContain("is not sold any more");
			expect(note.itemId).toBeUndefined();
		}
	});
	test("one of TF2's own looks opens itself: the Shop does not list it", () => {
		const note = wardrobeNote({
			id: "unusual-34",
			kind: "unusual",
			name: "Bubbling",
		});
		expect(note.itemId).toBe("unusual-34");
		expect(note.text).toContain("Bubbling is sold for");
	});
});

import { describe, expect, test } from "bun:test";

import {
	ITEM_IMAGE_RANDOM,
	ITEM_IMAGE_UNKNOWN,
	itemImageUrl,
	normalizeQuality,
	qualifiedName,
	qualityColor,
} from "./items";
import { wardrobeArt } from "./wardrobe-art";

test("qualifiedName: the quality once, also when the name has it", () => {
	expect(qualifiedName("Mythic", "Hat")).toBe("Mythic Hat");
	expect(qualifiedName("Mythic", "Mythic Pet Egg")).toBe("Mythic Pet Egg");
	expect(qualifiedName("Common", "common")).toBe("common");
	expect(qualifiedName("Rare", "Rarest Hat")).toBe("Rare Rarest Hat");
	expect(qualifiedName("", "Hat")).toBe("Hat");
	expect(qualifiedName(null, "Hat")).toBe("Hat");
});

describe("itemImageUrl", () => {
	test("legacy special cases", () => {
		expect(itemImageUrl("")).toBe(ITEM_IMAGE_UNKNOWN);
		expect(itemImageUrl(null)).toBe(ITEM_IMAGE_UNKNOWN);
		expect(itemImageUrl(undefined)).toBe(ITEM_IMAGE_UNKNOWN);
		expect(itemImageUrl("/")).toBe(ITEM_IMAGE_UNKNOWN);
		expect(itemImageUrl("random")).toBe(ITEM_IMAGE_RANDOM);
	});

	test("relative paths resolve under /assets/", () => {
		expect(itemImageUrl("images/items/hat.png")).toBe(
			"/assets/images/items/hat.png"
		);
		expect(itemImageUrl("/images/items/hat.png")).toBe(
			"/assets/images/items/hat.png"
		);
	});

	test("absolute http(s) URLs pass through", () => {
		expect(itemImageUrl("https://cdn.example/x.png")).toBe(
			"https://cdn.example/x.png"
		);
	});

	test("protocol-relative URLs cannot escape the asset origin", () => {
		expect(itemImageUrl("//evil.example/x.png")).toBe(
			"/assets/evil.example/x.png"
		);
	});

	test("redrawn legacy pictures resolve to titan's own art", () => {
		const disc = "/art/items/juggernaut-disc.webp";
		expect(itemImageUrl("images/items/consumables/juggernaut.png")).toBe(disc);
		expect(
			itemImageUrl("/assets/images/items/consumables/juggernaut.png")
		).toBe(disc);
		expect(itemImageUrl(disc)).toBe(disc);
	});

	test("the Wardrobe's pictures are served by the website", () => {
		const pose = wardrobeArt("pose-1.webp");
		expect(itemImageUrl(pose)).toBe(pose);
		expect(itemImageUrl("/wardrobe/pose-1.webp")).toBe(pose);
		expect(itemImageUrl("wardrobe/pose-1.webp")).toBe(pose);
		expect(itemImageUrl("/site-look/hat-party")).toBe("/site-look/hat-party");
	});

	test("is idempotent on its own output", () => {
		for (const input of [
			"",
			"random",
			"a/b.png",
			"https://x/y.png",
			"images/items/consumables/juggernaut.png",
		]) {
			const once = itemImageUrl(input);
			expect(itemImageUrl(once)).toBe(once);
		}
	});
});

describe("quality helpers", () => {
	test("normalize case-insensitively", () => {
		expect(normalizeQuality("legendary")).toBe("Legendary");
		expect(normalizeQuality("nope")).toBeNull();
	});

	test("unknown qualities fall back to Common", () => {
		expect(qualityColor("Titanium")).toBe("rgb(235 75 75)");
		expect(qualityColor("???")).toBe(qualityColor("Common"));
	});
});

describe("ITEM_IMAGE_UNKNOWN", () => {
	test("takes the place of the old site's ? picture too", () => {
		for (const path of [
			"images/items/unknown.gif",
			"/assets/images/items/unknown.png",
			"/art/items/no-picture.webp",
		]) {
			expect(itemImageUrl(path)).toBe(ITEM_IMAGE_UNKNOWN);
		}
	});
});

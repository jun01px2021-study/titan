/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ITEM_IMAGE_UNKNOWN } from "@hype/contracts/items";

import {
	avatarSource,
	itemSource,
	itemThumbUrl,
	resolveAssetUrl,
} from "./assets";

const SITE = "https://hype.example";

describe("resolveAssetUrl", () => {
	test("resolves site-relative paths and keeps absolute URLs", () => {
		expect(resolveAssetUrl("/avatars/a.png", SITE)).toBe(
			"https://hype.example/avatars/a.png"
		);
		expect(resolveAssetUrl("https://cdn.example/a.png", SITE)).toBe(
			"https://cdn.example/a.png"
		);
		expect(resolveAssetUrl("", SITE)).toBeNull();
		expect(resolveAssetUrl(null, SITE)).toBeNull();
	});
});

describe("itemThumbUrl", () => {
	test("raw stored paths (market APIs) are served from /assets/", () => {
		expect(itemThumbUrl("images/items/battle_cry.png", SITE)).toBe(
			"https://hype.example/assets/images/items/battle_cry.png"
		);
	});

	test("already-resolved /assets/ URLs (inventory) are unchanged", () => {
		expect(itemThumbUrl("/assets/images/items/battle_cry.png", SITE)).toBe(
			"https://hype.example/assets/images/items/battle_cry.png"
		);
	});

	test("absolute images are kept, no image is the website's default", () => {
		expect(itemThumbUrl("https://cdn.example/x.png", SITE)).toBe(
			"https://cdn.example/x.png"
		);
		expect(itemThumbUrl("random", SITE)).toBe(
			"https://hype.example/assets/images/items/random.png"
		);
		for (const none of [null, undefined, ""]) {
			expect(itemThumbUrl(none, SITE)).toBe(`${SITE}${ITEM_IMAGE_UNKNOWN}`);
		}
	});
});

describe("avatarSource", () => {
	const FULL = "https://avatars.steamstatic.com/0a1b2c_full.jpg";

	test("small places take Steam's 64 px picture, larger ones the full one", () => {
		expect(avatarSource(FULL, 32, SITE)).toEqual({
			original: FULL,
			small: "https://avatars.steamstatic.com/0a1b2c_medium.jpg",
		});
		expect(avatarSource(FULL, 36, SITE)).toEqual({
			original: FULL,
			small: null,
		});
	});

	test("other pictures are kept", () => {
		expect(avatarSource("/avatars/a.png", 16, SITE)).toEqual({
			original: "https://hype.example/avatars/a.png",
			small: null,
		});
		expect(avatarSource(null, 16, SITE)).toBeNull();
	});
});

describe("itemSource", () => {
	const small = (image: string, size = 48) =>
		itemSource(image, size, SITE)?.small;

	test("item art takes its ready-made 256 px copy and keeps the original", () => {
		expect(itemSource("images/items/hats/a.b.png", 48, SITE)).toEqual({
			original: "https://hype.example/assets/images/items/hats/a.b.png",
			small: "https://hype.example/assets/images/items-256/hats/a.b.webp",
		});
		expect(small("/art/items/gift-box.webp")).toBe(
			"https://hype.example/art/items-256/gift-box.webp"
		);
	});

	test("other legacy art is resized by the site", () => {
		expect(small("images/cards/scout.png")).toBe(
			"https://hype.example/img/v1/256/images/cards/scout.png.webp"
		);
	});

	test("no small copy: animated item art, other sites, big views", () => {
		expect(small("images/items/spin.gif")).toBeNull();
		expect(small("https://cdn.example/images/items/x.png")).toBeNull();
		expect(small("images/items/x.png", 200)).toBeNull();
		expect(itemSource(null, 48, SITE)?.small).toBe(
			"https://hype.example/art/items-256/no-picture.webp"
		);
	});
});

describe("the website's rules", () => {
	test("the copies the app asks for are the ones the website serves", () => {
		const read = (path: string) =>
			readFileSync(join(import.meta.dir, "../../..", path), "utf8");
		const art = read("packages/site/src/lib/art-src.ts");
		expect(art).toContain('ART_VERSION = "v1"');
		expect(art).toContain("items-256/");
		expect(read("packages/site/src/lib/avatar.ts")).toContain(
			'"$1_medium.jpg"'
		);
	});
});

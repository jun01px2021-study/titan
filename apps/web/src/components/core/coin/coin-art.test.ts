/// <reference types="bun" />

// #1925: which item pictures are a 3D coin.

import { expect, test } from "bun:test";

import { paintedArt } from "@/components/items/generated-art";

import { coin3dOf } from "./coin-art";

test.each(["credits", "gems", "luckycoins", "tickets"] as const)(
	"the art of %s is its 3D model",
	(currency) => {
		expect(coin3dOf(`/art/currency/${currency}.webp`)).toBe(currency);
		expect(coin3dOf(`/art/currency/${currency}-96.webp`)).toBe(currency);
	}
);

test("the Credits and Gems items are coins", () => {
	const coinOf = (image: string, name: string) =>
		coin3dOf(paintedArt(image, name));
	expect(coinOf("images/items/credits_medium.png", "Credits")).toBe("credits");
	expect(coinOf("images/items/gems.png", "Gems")).toBe("gems");
});

test("art without a 3D model stays a picture", () => {
	for (const src of [
		"/art/currency/xp.webp",
		"/art/currency/battlepass-xp.webp",
		"/assets/images/items/summer_coin.png",
		"https://example.com/art/currency/credits.webp",
		"",
		null,
		undefined,
	]) {
		expect(coin3dOf(src)).toBeNull();
	}
});

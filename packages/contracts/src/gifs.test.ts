import { describe, expect, test } from "bun:test";

import { GIF_MEDIA_HOSTS, isGifMediaUrl } from "./gifs";

describe("isGifMediaUrl", () => {
	test("takes the provider's media hosts", () => {
		for (const host of GIF_MEDIA_HOSTS) {
			expect(isGifMediaUrl(`https://${host}/ii/a/14/x.webp`)).toBe(true);
		}
	});

	test("refuses every other address", () => {
		for (const url of [
			"http://static.klipy.com/a.webp",
			"https://static.klipy.com:8443/a.webp",
			"https://me@static.klipy.com/a.webp",
			"https://klipy.com/a.webp",
			"https://api.klipy.com/a.webp",
			"https://static3.klipy.com/a.webp",
			"https://static.klipy.com.example.com/a.webp",
			"https://example.com/static.klipy.com/a.webp",
			"https://static.klipy.com/a.webp) ![](https://example.com/b.png",
			"static.klipy.com/a.webp",
			"",
		]) {
			expect(isGifMediaUrl(url)).toBe(false);
		}
	});
});

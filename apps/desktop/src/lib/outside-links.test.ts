import { describe, expect, test } from "bun:test";

import { browserAddress } from "./outside-links";

const HERE = "http://tauri.localhost";

describe("links that leave the launcher", () => {
	test("another site opens in the browser, in a new tab or not", () => {
		const link = "https://www.youtube.com/watch?v=abc#t=5";
		expect(browserAddress(link, true, HERE)).toBe(link);
		expect(browserAddress(link, false, HERE)).toBe(link);
	});

	test("a page of the window opens on the site, only in a new tab", () => {
		const rules = `${HERE}/rules?from=feed#chat`;
		expect(browserAddress(rules, true, HERE)).toBe(
			"https://titan.tf/rules?from=feed#chat"
		);
		expect(browserAddress(rules, false, HERE)).toBeNull();
		expect(browserAddress(`${HERE}/#settings`, true, HERE)).toBeNull();
	});

	test("anything that is no web address stays", () => {
		expect(browserAddress("mailto:a@b.example", true, HERE)).toBeNull();
		expect(browserAddress("blob:http://x/1", true, HERE)).toBeNull();
		expect(browserAddress("not a link", true, HERE)).toBeNull();
	});
});

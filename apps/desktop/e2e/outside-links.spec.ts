// Links that leave the launcher (src/lib/outside-links.ts). The window opens no
// new tabs, so each goes to the browser; the mock's `open_link` is window.open.
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { open } from "./helpers";

/** Puts a link on the page and keeps what the browser is asked to open. */
const addLink = (page: Page, href: string) =>
	page.evaluate((address) => {
		const opened: string[] = [];
		window.open = (url) => {
			opened.push(String(url));
			return null;
		};
		Object.assign(window, { opened });
		const link = document.createElement("a");
		link.href = address;
		link.target = "_blank";
		link.textContent = "Outside link";
		link.style.cssText =
			"position:fixed;inset:200px auto auto 400px;z-index:9999";
		document.body.append(link);
	}, href);
const opened = (page: Page) =>
	page.evaluate(() => (window as unknown as { opened: string[] }).opened);

for (const [name, href, address] of [
	["another site", "https://example.com/a?b=1", "https://example.com/a?b=1"],
	[
		"a page of titan.tf",
		"/market?sort=new",
		"https://titan.tf/market?sort=new",
	],
] as const) {
	for (const button of ["left", "middle"] as const) {
		test(`${name}, ${button} button: the browser opens it once`, async ({
			context,
			page,
		}) => {
			await open(page, "home", ["no-auto-update"]);
			await addLink(page, href);
			await page.getByRole("link", { name: "Outside link" }).click({ button });
			await expect.poll(() => opened(page)).toEqual([address]);
			expect(context.pages()).toHaveLength(1);
			await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
		});
	}
}

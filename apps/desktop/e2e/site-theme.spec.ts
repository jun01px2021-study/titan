// #1784: the site theme the account wears is on the launcher too, from the
// first paint of the next start, and goes with the account. Browser mock, as
// in desktop.spec.ts.
import { expect, test } from "@playwright/test";

import { open, watch } from "./helpers";

test("the worn site theme is on the window and goes on sign-out", async ({
	page,
}) => {
	const problems = watch(page);
	const root = page.locator("html");
	await open(page, "home", ["signed-in", "no-auto-update", "site-theme"]);
	await expect(root).toHaveAttribute("data-site-theme", "mann-co");
	expect(await page.evaluate(() => localStorage.getItem("site-theme"))).toBe(
		"mann-co"
	);
	await open(page, "home", ["no-auto-update"]);
	await expect(root).not.toHaveAttribute("data-site-theme");
	expect(problems).toEqual([]);
});

test("a design of the member's own colors the window, and goes on sign-out (#1947)", async ({
	page,
}) => {
	const problems = watch(page);
	const root = page.locator("html");
	const color = () =>
		root.evaluate((html) => html.style.getPropertyValue("--mine-sheet"));
	await open(page, "home", ["signed-in", "no-auto-update", "own-site-theme"]);
	await expect(root).toHaveAttribute("data-site-theme", "own");
	expect(await color()).not.toBe("");
	expect(
		await page.evaluate(() => localStorage.getItem("site-theme-own"))
	).toContain("--mine-sheet");
	await open(page, "home", ["no-auto-update"]);
	await expect(root).not.toHaveAttribute("data-site-theme");
	expect(await color()).toBe("");
	expect(problems).toEqual([]);
});

// The ban screen (#835, src/components/ban-screen.tsx) in place of the whole
// launcher, against the browser mock.
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { open, seriousViolations, watch } from "./helpers";

const screen = (page: Page) =>
	page.getByRole("heading", { level: 1, name: "You are banned from Titan" });
const pages = (page: Page) =>
	page.getByRole("navigation", { name: "Pages" });

for (const theme of ["light", "dark"] as const) {
	test(`a banned account sees its ban on every page (${theme})`, async ({
		page,
	}) => {
		const problems = watch(page);
		await page.emulateMedia({ colorScheme: theme });
		for (const hash of ["home", "downloads", "settings"]) {
			await open(page, hash, ["signed-in", "banned"]);
			await expect(screen(page)).toBeVisible();
			await expect(pages(page)).toHaveCount(0);
			await page.goto("about:blank");
		}
		await open(page, "home", ["signed-in", "banned"]);
		await expect(screen(page)).toBeVisible();
		await expect(page.getByText("Using cheats on Titan servers")).toBeVisible();
		await expect(page.getByText(/^Expires .*\d{4}/)).toBeVisible();
		await expect(
			page.getByRole("button", { name: "Appeal on titan.tf" })
		).toBeEnabled();
		expect(await seriousViolations(page)).toEqual([]);
		expect(problems).toEqual([]);
	});
}

test("a permanent ban says so, and signing out opens the launcher", async ({
	page,
}) => {
	await open(page, "home", ["signed-in", "ban-permanent"]);
	await expect(screen(page)).toBeVisible();
	await expect(page.getByText("Permanent", { exact: true })).toBeVisible();
	await page.getByRole("button", { name: "Sign out" }).click();
	await expect(screen(page)).toHaveCount(0);
	await expect(pages(page)).toBeVisible();
	await expect(
		page.getByRole("button", { name: "Sign in with Titan" })
	).toBeVisible();
});

test("a banned account that signs in is not welcomed", async ({ page }) => {
	await open(page, "home", ["banned"]);
	await page.getByRole("button", { name: "Sign in with Titan" }).click();
	await expect(screen(page)).toBeVisible();
	await expect(page.getByText("Signed in as")).toHaveCount(0);
});

test("a request refused with BANNED brings the screen up", async ({ page }) => {
	await open(page, "home", ["signed-in", "ban-lands"]);
	await expect(pages(page)).toBeVisible();
	await pages(page).getByRole("button", { name: "Chat" }).click();
	await expect(screen(page)).toBeVisible();
	await expect(pages(page)).toHaveCount(0);
});

test("a lifted ban opens the launcher by itself", async ({ page }) => {
	await page.clock.install();
	await open(page, "home", ["signed-in", "banned", "ban-lifts"]);
	await expect(screen(page)).toBeVisible();
	await page.clock.fastForward(31_000);
	await expect(screen(page)).toHaveCount(0);
	await expect(pages(page)).toBeVisible();
});

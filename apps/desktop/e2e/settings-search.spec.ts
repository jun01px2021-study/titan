// The search over every setting in the Settings header
// (src/components/settings-search.tsx, src/lib/settings-index.ts).
import { expect, type Page, test } from "@playwright/test";

import { open, seriousViolations, watch } from "./helpers";

/** Folder for screenshots of the page; none are taken without it. */
const SHOTS = process.env.PLAY_SHOTS;

const searchBox = (page: Page) =>
	page.getByRole("textbox", { name: "Search settings" });

test("typing narrows the page to matching settings, marked", async ({
	page,
}) => {
	const problems = watch(page);
	await open(page, "settings", ["no-auto-update"]);
	const box = searchBox(page);
	await box.fill("tray");
	const results = page.locator("[data-slot='page-body']");
	await expect(
		results.getByRole("button", { name: /Close to tray/u })
	).toBeVisible();
	await expect(results.locator("mark").first()).toHaveText(/tray/iu);
	// The sections step aside while results show; nothing that does not match.
	await expect(
		page.getByRole("switch", { name: "Close to tray" })
	).toBeHidden();
	await expect(
		results.getByRole("button", { name: /Download concurrency/u })
	).toHaveCount(0);
	await expect(page.getByText(/^\d+ settings?$/u)).toBeAttached();
	expect(await seriousViolations(page)).toEqual([]);

	// Picking one goes back to the page, at that row, lit up.
	await results.getByRole("button", { name: /Close to tray/u }).click();
	await expect(box).toHaveValue("");
	const row = page.locator("#setting-close-to-tray");
	await expect(row).toBeInViewport();
	await expect(row).toHaveClass(/outline-brand/u);
	await expect(
		page.getByRole("switch", { name: "Close to tray" })
	).toBeVisible();
	expect(problems).toEqual([]);
});

test("nothing found says so and clears", async ({ page }) => {
	await open(page, "settings", ["no-auto-update"]);
	const box = searchBox(page);
	await box.fill("xyzzy");
	await expect(page.getByText("No settings match “xyzzy”")).toBeVisible();
	await page.getByRole("button", { name: "Clear search" }).first().click();
	await expect(box).toHaveValue("");
	await expect(box).toBeFocused();
	await expect(
		page.getByRole("switch", { name: "Close to tray" })
	).toBeVisible();
});

test("/ jumps to the box, Enter opens the first result, Escape clears", async ({
	page,
}) => {
	await open(page, "settings", ["no-auto-update"]);
	const box = searchBox(page);
	await page.locator("body").press("/");
	await expect(box).toBeFocused();
	await page.keyboard.type("logs");
	await page.keyboard.press("Escape");
	await expect(box).toHaveValue("");
	await page.keyboard.type("quit");
	await page.keyboard.press("Enter");
	await expect(page.locator("#setting-quit")).toBeInViewport();
	await expect(page.getByRole("button", { name: "Quit" })).toBeVisible();
});

test("Back brings the search back", async ({ page }) => {
	await open(page, "settings", ["no-auto-update"]);
	await searchBox(page).fill("theme");
	await page.getByRole("button", { name: "Downloads", exact: true }).click();
	await expect(searchBox(page)).toHaveCount(0);
	await page.goBack();
	await expect(searchBox(page)).toHaveValue("theme");
	await expect(
		page
			.locator("[data-slot='page-body']")
			.getByRole("button", { name: /Theme/u })
	).toBeVisible();
	// A fresh visit starts empty.
	await page.getByRole("button", { name: "Downloads", exact: true }).click();
	await page.getByRole("button", { exact: true, name: "Settings" }).click();
	await expect(searchBox(page)).toHaveValue("");
});

test("Which TF2 is found only when there are two", async ({ page }) => {
	await open(page, "settings", ["no-auto-update"]);
	await searchBox(page).fill("which");
	await expect(page.getByText("No settings match “which”")).toBeVisible();
	await open(page, "settings", ["no-auto-update", "mac-bottles"]);
	await searchBox(page).fill("which");
	await page
		.locator("[data-slot='page-body']")
		.getByRole("button", { name: /Which TF2/u })
		.click();
	await expect(page.getByRole("combobox", { name: "Which TF2" })).toBeVisible();
});

test("screenshots of the search and the slider", async ({ page }) => {
	test.skip(!SHOTS, "PLAY_SHOTS not set");
	await page.setViewportSize({ height: 800, width: 1280 });
	await open(page, "settings", ["no-auto-update"]);
	for (const theme of ["Light", "Dark"]) {
		await searchBox(page).fill("");
		await page.getByRole("button", { exact: true, name: theme }).click();
		await page.screenshot({
			animations: "disabled",
			path: `${SHOTS}/settings-slider-${theme.toLowerCase()}.png`,
		});
		await searchBox(page).fill("down");
		await page.screenshot({
			animations: "disabled",
			path: `${SHOTS}/settings-search-${theme.toLowerCase()}.png`,
		});
	}
});

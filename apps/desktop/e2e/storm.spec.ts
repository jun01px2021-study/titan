// The Overcharge Storm (#1973) against the browser mock (site/mock-api.ts):
// the next one on Home with its reminder, the bar while one is on, and
// neither without a Storm.
import { expect, type Page, test } from "@playwright/test";

import { open, seriousViolations, watch } from "./helpers";

const CARD = "[data-testid=next-storm]";
const BAR = "[data-slot=storm-banner]";
const storm = (page: Page) =>
	page.getByRole("region", { name: "Overcharge Storm" });

test("Home counts down to the next Storm and saves the reminder", async ({
	page,
}) => {
	const problems = watch(page);
	await open(page, "home", ["no-auto-update", "signed-in", "storm-next"]);
	await expect(
		storm(page).getByText(/^Starts in (?:2h 00m|1h 59m)$/u)
	).toBeVisible();
	const remind = storm(page).getByRole("switch", {
		name: "Remind me 10 min before",
	});
	await expect(remind).not.toBeChecked();
	await remind.click();
	await expect(remind).toBeChecked();
	expect(await seriousViolations(page, CARD)).toEqual([]);
	expect(problems).toEqual([]);
});

test("while a Storm is on, a bar with the time left stands on a page", async ({
	page,
}) => {
	const problems = watch(page);
	await open(page, "settings", ["no-auto-update", "storm"]);
	await expect(storm(page)).toContainText(/9:\d\d/u);
	await expect(storm(page).getByRole("button")).toBeVisible();
	expect(await seriousViolations(page, BAR)).toEqual([]);
	expect(problems).toEqual([]);
});

test("without a Storm there is no card", async ({ page }) => {
	await open(page, "home", ["no-auto-update"]);
	await expect(page.getByRole("region", { name: "Live now" })).toBeVisible();
	await expect(page.locator(CARD)).toHaveCount(0);
	await expect(page.locator(BAR)).toHaveCount(0);
});

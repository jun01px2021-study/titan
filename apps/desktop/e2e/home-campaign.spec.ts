// Home's limited campaign card (#1684) against the browser mock
// (mock-live.ts): the countdown to its start and end, the way to its
// contracts, and no card without a campaign.
import { expect, type Page, test } from "@playwright/test";

import { open, seriousViolations, watch } from "./helpers";

const CARD = "[data-testid=home-campaign]";
const card = (page: Page) =>
	page.getByRole("region", { name: "Limited campaign: New Year" });

test("before it opens: counts down to its start and its end", async ({
	page,
}) => {
	const problems = watch(page);
	await open(page, "home", ["no-auto-update", "live-campaign"]);
	await expect(card(page).getByText(/^Starts in 6 d/u)).toBeVisible();
	await expect(card(page).getByText(/^Ends in 9 d/u)).toBeVisible();
	const violations = await seriousViolations(page, CARD);
	expect(violations).toEqual([]);
	expect(problems).toEqual([]);
	await card(page).getByRole("button", { name: "See contracts" }).click();
	await expect(page.locator("[data-mock-site]")).toHaveText(
		"titan.tf/contracts/campaign"
	);
});

test("without a campaign there is no card", async ({ page }) => {
	await open(page, "home", ["no-auto-update"]);
	await expect(page.getByRole("region", { name: "Live now" })).toBeVisible();
	await expect(page.getByTestId("home-campaign")).toHaveCount(0);
});

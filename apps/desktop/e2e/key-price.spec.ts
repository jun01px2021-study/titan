// #844: what a key trades for, in Downloads, against the browser mock
// (src/lib/mock-key-price.ts). PLAY_SHOTS saves screenshots for the issue.
import { expect, test } from "@playwright/test";

import { open, seriousViolations, watch } from "./helpers";

const shots = process.env.PLAY_SHOTS;

test("the key price stands in Downloads and is found by search", async ({
	page,
}) => {
	const problems = watch(page);
	await open(page, "downloads", ["no-auto-update"]);
	const card = page.getByTestId("key-price");
	await expect(card).toContainText("63.22 ref");
	await expect(card).toContainText("0.0158 keys");
	await expect(card.getByRole("button", { name: "backpack.tf" })).toBeVisible();
	await card.scrollIntoViewIfNeeded();
	if (shots) {
		await page.screenshot({ path: `${shots}/844-key-price.png` });
	}
	await expect.poll(() => seriousViolations(page)).toEqual([]);

	const search = page.getByRole("searchbox");
	await search.fill("refined");
	await expect(card).toBeVisible();
	await expect(
		page.getByRole("button", { name: "Game settings: open" })
	).toHaveCount(0);
	await search.fill("zzz");
	await expect(card).toHaveCount(0);
	expect(problems).toEqual([]);
});

test("too few listings: the card says there is no price", async ({ page }) => {
	await open(page, "downloads", ["no-auto-update", "no-key-price"]);
	await expect(page.getByTestId("key-price")).toContainText(
		"Too few listings right now to tell a price."
	);
});

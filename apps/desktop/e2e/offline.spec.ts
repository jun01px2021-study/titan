// titan.tf out of reach (#1380) against the browser mock: the banner, the
// saved lists under it, pages with nothing saved, and coming back by itself.
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { open, seriousViolations, watch } from "./helpers";

/** What a failure must never show: codes, dumps and error classes. */
const RAW =
	/undefined|\[object|HTTP[_ ]\d|Error:|error sending|network error|os error|\bnull\b/u;

const banner = (page: Page) =>
	page.locator('[data-slot="connection-banner"]').getByRole("status");

const PAGES = [
	"home",
	"feed",
	"content",
	"huds",
	"custom",
	"chat",
	"account",
	"settings",
	"site/activity",
];

for (const state of ["offline", "titan-down"]) {
	for (const saved of [true, false]) {
		const name = `${state}, ${saved ? "with saved lists" : "nothing saved"}`;
		test(`every page opens and speaks plainly: ${name}`, async ({ page }) => {
			const problems = watch(page);
			const mocks = ["signed-in", "no-auto-update", state];
			if (!saved) {
				mocks.push("nothing-saved");
			}
			for (const hash of PAGES) {
				await open(page, hash, mocks);
				await expect(banner(page)).toContainText(
					state === "offline" ? "Can't reach titan.tf" : "titan.tf is down"
				);
				await expect(page.locator("main")).not.toContainText(RAW);
			}
			expect(problems).toEqual([]);
		});
	}
}

test("saved servers show with the time they are from", async ({ page }) => {
	await open(page, "home", ["signed-in", "no-auto-update", "offline"]);
	await expect(banner(page)).toContainText(/Last updated .*Dec/u);
	await expect(page.getByText(/live when last updated/u)).toBeVisible();
	expect(await seriousViolations(page)).toEqual([]);
});

test("a PC without a network says so", async ({ context, page }) => {
	await open(page, "home", ["no-auto-update", "offline"]);
	await context.setOffline(true);
	await expect(banner(page)).toContainText("You're offline.");
	await context.setOffline(false);
	await expect(banner(page)).toContainText("Can't reach titan.tf");
});

test("nothing saved: the servers offer Retry", async ({ page }) => {
	await open(page, "home", ["no-auto-update", "offline", "nothing-saved"]);
	await expect(banner(page)).not.toContainText("Last updated");
	const alert = page
		.getByRole("alert")
		.filter({ hasText: "Couldn't load the servers" });
	await expect(alert.getByRole("button", { name: "Retry" })).toBeEnabled();
	expect(await seriousViolations(page)).toEqual([]);
});

test("Retry brings everything back once titan.tf answers", async ({ page }) => {
	await open(page, "home", [
		"no-auto-update",
		"offline",
		"nothing-saved",
		"back-online",
	]);
	await banner(page).getByRole("button", { name: "Retry" }).click();
	await expect(page.getByText("Back online")).toBeVisible();
	await expect(banner(page)).toHaveCount(0);
	await expect(page.getByText(/live now/u)).toBeVisible();
});

test("the network coming back needs no press", async ({ page }) => {
	await open(page, "site/activity", [
		"no-auto-update",
		"offline",
		"back-online",
	]);
	await expect(page.getByRole("alert")).toContainText("Can't reach titan.tf");
	await page.evaluate(() => window.dispatchEvent(new Event("online")));
	await expect(banner(page)).toHaveCount(0);
	await expect(page.getByRole("alert")).toHaveCount(0);
});

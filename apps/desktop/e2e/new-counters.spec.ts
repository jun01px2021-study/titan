// The sidebar's "new" counters (#1559) count what is new on a titan.tf page of
// their own. None of the launcher's seven rows (#1672) leads to one, so news
// waiting elsewhere on the site (`?mock=news`) puts no number on them.
import { expect, test } from "@playwright/test";

import { open, watch } from "./helpers";

test("news of pages without a row puts no counter on another row", async ({
	page,
}) => {
	const problems = watch(page);
	await open(page, "home", ["no-auto-update", "signed-in", "news"]);
	const nav = page.getByRole("navigation", { name: "Pages" });
	await expect(
		nav.getByRole("button", { exact: true, name: "Studio" })
	).toBeVisible();
	await page.waitForLoadState("networkidle");
	await expect(nav.locator(".badge-pop")).toHaveCount(0);
	expect(problems).toEqual([]);
});

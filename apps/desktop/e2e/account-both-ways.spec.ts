// One choice for titan.tf and the launcher (#668): a change on the account shows
// in the launcher while it is open, and a pick in the launcher is on the
// account. Against the browser mock (src/lib/mock-settings.ts,
// src/site/mock-api.ts); the same two ways with real requests are in
// src-tauri/src/account_settings/tests.rs.
import { expect, type Page, test } from "@playwright/test";

import { open } from "./helpers";

const SYNCED = ["signed-in", "settings-on-site", "no-auto-update"];

const theme = (page: Page, name: string) =>
	page.getByRole("button", { exact: true, name });

/** The launcher reads the account; with `appearance`, after it was changed on titan.tf. */
const sync = (page: Page, detail: { appearance?: string } = {}) =>
	page.evaluate((value) => {
		window.dispatchEvent(new CustomEvent("mock:account", { detail: value }));
	}, detail);

test("the theme goes from the account to the launcher and back", async ({
	page,
}) => {
	await open(page, "settings", SYNCED);
	const html = page.locator("html");
	await expect(theme(page, "Light")).toHaveAttribute("aria-pressed", "true");
	await expect(html).toHaveClass(/light/u);

	await sync(page, { appearance: "dark" });
	await expect(theme(page, "Dark")).toHaveAttribute("aria-pressed", "true");
	await expect(html).toHaveClass(/dark/u);

	await theme(page, "Light").click();
	await expect(html).toHaveClass(/light/u);
	// The account's older value comes in while the pick is still being saved.
	await sync(page);
	await expect(theme(page, "Light")).toHaveAttribute("aria-pressed", "true");
	await expect(html).toHaveClass(/light/u);
	// What the account has now: the launcher's pick.
	await sync(page);
	await expect(theme(page, "Light")).toHaveAttribute("aria-pressed", "true");
	await expect(html).toHaveClass(/light/u);
});

test("others' flair turned off here before goes to an account without a choice", async ({
	page,
}) => {
	await page.addInitScript(() => localStorage.setItem("others-flair", "off"));
	await open(page, "settings", SYNCED);
	const flair = page.getByRole("switch", { name: "Show other players' flair" });
	const kept = () => page.evaluate(() => localStorage.getItem("others-flair"));
	// The account has it now (lib/others-flair.ts).
	await expect.poll(kept).toBe("off:account");
	await expect(flair).not.toBeChecked();

	await flair.click();
	await expect(flair).toBeChecked();
	await expect.poll(kept).toBeNull();
});

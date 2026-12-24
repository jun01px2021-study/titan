// The We Are Titan picture pack: it goes to the Pictures folder, so it
// installs without TF2 (src-tauri/src/content/pictures.rs, mocked in
// src/lib/mock-packs.ts).
import { expect, test } from "@playwright/test";

import { open, seriousViolations, watch } from "./helpers";

const SAVED_TO =
	"Saved to /home/player/Pictures/We Are Titan. Nothing goes into TF2.";

test.describe("We Are Titan pictures", () => {
	test("installs without TF2 and opens its folder", async ({ page }) => {
		await open(page, "content", ["pictures", "no-tf2", "no-auto-update"]);
		const section = page.getByRole("region", { name: "Pictures and brand" });
		// TF2 packs wait for TF2; the picture pack does not.
		await expect(
			page.getByRole("button", { name: "Titan Maps: install" })
		).toBeDisabled();
		await section
			.getByRole("button", { name: "We Are Titan: install" })
			.click();
		await expect(section.getByText("Installed", { exact: true })).toBeVisible({
			timeout: 20_000,
		});
		expect(await seriousViolations(page)).toEqual([]);
		await section
			.getByRole("button", { name: "We Are Titan: details" })
			.click();
		await expect(page.getByText(SAVED_TO)).toBeVisible();
		await expect(
			page.getByRole("button", { name: "Open folder" })
		).toBeEnabled();
	});

	test("its page shows the community's pictures", async ({ page }) => {
		await open(page, "downloads/weare-titan", ["pictures", "no-auto-update"]);
		await expect(
			page.getByRole("img", { name: /^We Are Titan, 1 of \d+$/u })
		).toBeVisible();
		await expect(page.getByText(SAVED_TO)).toBeVisible();
	});

	test("sends a screenshot and lists yours on the site's own page (#572)", async ({
		page,
	}) => {
		const problems = watch(page);
		const site = page.locator("[data-mock-site]");
		await open(page, "downloads/weare-titan", [
			"pictures",
			"no-auto-update",
			"signed-in",
		]);
		const list = page.getByRole("button", { name: "My submissions" });
		await expect(list).toBeVisible();
		expect(await seriousViolations(page)).toEqual([]);
		await page.getByRole("button", { name: "Send a screenshot" }).click();
		await expect(site).toBeVisible();
		await expect(site).toHaveText("titan.tf/weare#submit");
		await expect(page).toHaveURL(/#site\/weare#submit$/u);

		await page.getByRole("button", { exact: true, name: "Back" }).click();
		await expect(site).toHaveCount(0);
		await list.click();
		await expect(site).toBeVisible();
		await expect(site).toHaveText("titan.tf/weare#my-submissions");
		await expect(page).toHaveURL(/#site\/weare#my-submissions$/u);
		expect(problems).toEqual([]);
	});

	test("signed out: the form asks to sign in, and stays open after it", async ({
		page,
	}) => {
		const site = page.locator("[data-mock-site]");
		await open(page, "downloads/weare-titan", [
			"pictures",
			"no-auto-update",
			"site-sign-in",
		]);
		await expect(
			page.getByText("You sign in with Steam before you send it.")
		).toBeVisible();
		await expect(
			page.getByRole("button", { name: "My submissions" })
		).toHaveCount(0);
		expect(await seriousViolations(page)).toEqual([]);
		await page.getByRole("button", { name: "Send a screenshot" }).click();
		// The site's own Sign in button starts the launcher's sign-in.
		await expect(
			page.getByRole("button", { name: /^Account menu for /u })
		).toBeVisible();
		await expect(site).toHaveText("titan.tf/weare#submit");
	});

	test("uninstalling keeps the player's own pictures", async ({ page }) => {
		await open(page, "content", ["pictures", "no-auto-update"]);
		await page.getByRole("button", { name: "We Are Titan: install" }).click();
		await page
			.getByRole("button", { name: "We Are Titan: more" })
			.click({ timeout: 20_000 });
		await page.getByRole("menuitem", { name: "Uninstall" }).click();
		await expect(page.getByRole("alertdialog")).toContainText(
			"Removes the pack's pictures from /home/player/Pictures/We Are Titan. Pictures you added there stay."
		);
		await page
			.getByRole("alertdialog")
			.getByRole("button", { name: "Uninstall" })
			.click();
		await expect(page.getByRole("alertdialog")).toHaveCount(0);
		await expect(
			page.getByRole("button", { name: "We Are Titan: install" })
		).toBeVisible();
	});
});

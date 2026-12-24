// The next map update (#427): staff set the date with a note, the map page
// counts down to it, and staff take it away again.
import { expect, test } from "@playwright/test";

import { clickUntil } from "../flows/helpers";
import { SLOW } from "../social-proof/kit";
import { dialogWith, enter, shoot } from "./kit";

const NOTE = "12 new MvM maps";

test("staff set the next map update and the map page counts down to it", async ({
	browser,
}) => {
	test.setTimeout(240_000);
	const admin = await enter(browser, "admin");
	const player = await enter(browser, "user2");
	const staff = admin.page;
	const { page } = player;
	const band = page.getByText("Next map update in", { exact: true });
	const form = dialogWith(staff, "Next map update");
	const open = () =>
		clickUntil(staff.getByRole("button", { name: "Next update" }), form);

	await staff.goto("/admin/servers/maps");
	await open();
	await form.getByRole("button", { name: /one week from now/ }).click();
	await form.getByLabel("Note (optional)").fill(NOTE);
	await shoot(staff, "427-staff-form");
	await form.getByRole("button", { exact: true, name: "Save" }).click();
	await expect(form).toHaveCount(0, SLOW);

	await expect(async () => {
		await page.goto("/maps");
		await expect(band).toBeVisible({ timeout: 5000 });
	}).toPass(SLOW);
	await expect(page.getByText(NOTE)).toBeVisible();
	await shoot(page, "427-map-page");

	await open();
	await form.getByRole("button", { name: "Remove countdown" }).click();
	await expect(form).toHaveCount(0, SLOW);
	// The map page may show the old answer for as long as it is cached (30 s).
	await expect(async () => {
		await page.goto("/maps");
		await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
		await expect(band).toHaveCount(0, { timeout: 5000 });
	}).toPass({ timeout: 90_000 });
	await admin.context.close();
	await player.context.close();
});

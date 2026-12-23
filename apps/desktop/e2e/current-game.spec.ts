// #1319: the account card says which server TF2 is on, also when it isn't
// titan.tf's, and that TF2 is in the menus or can't be told. Browser mock.
// PLAY_SHOTS saves screenshots for the issue.
import { expect, test } from "@playwright/test";

import { open, seriousViolations, startTf2, watch } from "./helpers";

const shots = process.env.PLAY_SHOTS;
const SIGNED_IN = ["no-auto-update", "signed-in"];
const PLACES = [
	["playing", "Playing on Titan SEA #1 · Coal Town", true],
	[
		"playing-elsewhere",
		"Playing on Dustbowl All Day | No Crits · cp_dustbowl",
		false,
	],
	["tf2-menu", "In TF2's menus, not on a server", false],
	[
		"tf2-unknown",
		"TF2 is open. Steam doesn't show which server you're on.",
		false,
	],
] as const;

for (const theme of ["dark", "light"] as const) {
	test(`${theme}: the account card says where TF2 is`, async ({ page }) => {
		const problems = watch(page);
		await page.addInitScript(
			(value) => localStorage.setItem("theme", value),
			theme
		);
		const card = page.getByRole("region", { name: "Account" });
		for (const [mock, text, ours] of PLACES) {
			await open(page, "home", [...SIGNED_IN, mock]);
			await expect(card.getByText(text, { exact: true })).toBeVisible();
			await expect(
				card.getByRole("button", { name: "Server page" })
			).toHaveCount(ours ? 1 : 0);
			if (shots) {
				await expect(page.locator("#splash")).toHaveCount(0);
				await card.screenshot({
					path: `${shots}/1319-launcher-${mock}-${theme}.png`,
				});
			}
		}
		expect(await seriousViolations(page)).toEqual([]);
		expect(problems).toEqual([]);
	});
}

test("nothing about TF2 while it is closed, and within seconds of its start", async ({
	page,
}) => {
	await open(page, "home", SIGNED_IN);
	const card = page.getByRole("region", { name: "Account" });
	await expect(card.getByText("Heavy Weapons Guy")).toBeVisible();
	await expect(card.getByText(/TF2/u)).toHaveCount(0);
	await startTf2(page);
	await expect(card.getByText("In TF2's menus, not on a server")).toBeVisible({
		timeout: 10_000,
	});
});

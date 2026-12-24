// #766, #767: role tags are symbols like the in-game role marks, with the
// role's name only in the tooltip: on hover with a mouse, on a tap on a touch
// screen. The owner shows the Admin mark. Browser mock, as in desktop.spec.ts.
// SHOTS_DIR saves screenshots for the issue.
import { PLUS_HEART } from "@hype/contracts/role-marks";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { open } from "./helpers";

const shots = process.env.SHOTS_DIR;

const mark = (page: Page, kind: string) =>
	page
		.getByRole("log", { name: "Global messages" })
		.locator(`[data-role-mark="${kind}"]`)
		.first();

/** The shared tooltip (Base UI's popup carries no tooltip role). */
const tip = (page: Page) => page.locator(`[data-slot="tooltip-content"]`);

/** The chat page, reading Global (it opens on the welcome). */
async function openGlobal(page: Page) {
	await open(page, "chat", ["signed-in", "no-auto-update"]);
	await page.getByRole("button", { name: "Start chatting" }).click();
}

test.describe("role marks", () => {
	for (const theme of ["dark", "light"] as const) {
		test(`${theme}: every staff and Titan+ tag is a symbol named in its tooltip`, async ({
			page,
		}) => {
			await page.addInitScript((value) => {
				localStorage.setItem("theme", value);
			}, theme);
			await openGlobal(page);
			await expect(mark(page, "mod")).toBeVisible();
			await expect(page.getByText("Chief Admin")).toHaveCount(0);
			for (const [kind, name] of [
				["admin", "Admin"],
				["mod", "Mod"],
				["plus", "Titan+"],
			] as const) {
				const symbol = mark(page, kind);
				await expect(symbol).toBeVisible();
				await expect(symbol).toHaveAttribute("aria-label", name);
				// No visible label next to the name: the symbol only.
				await expect(symbol).toHaveText(kind === "plus" ? PLUS_HEART : "");
				await symbol.hover();
				await expect(tip(page)).toHaveText(name);
				if (shots) {
					await page.screenshot({
						path: `${shots}/767-launcher-${kind}-${theme}.png`,
					});
				}
				await page.mouse.move(1, 1);
				await expect(tip(page)).toHaveCount(0);
			}
			if (shots) {
				await page.screenshot({
					path: `${shots}/767-launcher-chat-${theme}.png`,
				});
			}
		});
	}
});

test("your own row shows every mark you have (#1502)", async ({ page }) => {
	await open(page, "home", ["signed-in", "staff", "no-auto-update"]);
	const row = page.getByRole("button", { name: /^Account menu for /u });
	await expect(row.locator("[data-role-mark]")).toHaveCount(2);
	await expect(row.locator("[data-role-mark]").nth(0)).toHaveAttribute(
		"data-role-mark",
		"mod"
	);
	await expect(row.locator("[data-role-mark]").nth(1)).toHaveAttribute(
		"data-role-mark",
		"plus"
	);
});

test.describe("on a touch screen", () => {
	test.use({ hasTouch: true });

	test("a tap shows the name, and it closes by itself", async ({ page }) => {
		await openGlobal(page);
		const symbol = mark(page, "admin");
		await symbol.tap();
		await expect(tip(page)).toHaveText("Admin");
		await expect(tip(page)).toHaveCount(0, { timeout: 5000 });
		// A second tap opens it again, a tap elsewhere closes it.
		await symbol.tap();
		await expect(tip(page)).toHaveText("Admin");
		await page.getByRole("heading", { level: 2, name: "Global" }).tap();
		await expect(tip(page)).toHaveCount(0);
	});
});

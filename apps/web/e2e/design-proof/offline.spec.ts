// The site without a connection (#528): the app on a home screen registers the
// service worker, and a page that can't be reached shows our own page, in the
// player's theme. The page opens by itself once the connection is back.
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";

import { SCREENSHOT_DIR } from "../env";
import { DESKTOP, PHONE } from "../new-marks/kit";
import { SLOW } from "../social-proof/kit";
import { enter } from "./kit";

/** As the installed app: its display mode is what the site asks for. */
const AS_APP = () => {
	const { matchMedia } = window;
	window.matchMedia = (query) =>
		query.includes("display-mode: standalone")
			? matchMedia.call(window, "all")
			: matchMedia.call(window, query);
};

/** The offline page runs none of the site's code: the theme needs a reload. */
async function shootOffline(page: Page): Promise<void> {
	for (const theme of ["dark", "light"] as const) {
		await page.evaluate((value) => localStorage.setItem("theme", value), theme);
		await page.reload({ waitUntil: "domcontentloaded" });
		await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
		for (const size of [PHONE, DESKTOP]) {
			await page.setViewportSize(size);
			await page.screenshot({
				animations: "disabled",
				path: join(
					SCREENSHOT_DIR,
					"design-proof",
					`528-offline-${theme}-${size.width}.png`
				),
			});
		}
	}
}

test("without a connection the app shows its own page (#528)", async ({
	browser,
}) => {
	test.setTimeout(180_000);
	const { context, page } = await enter(browser, "user");
	await page.addInitScript(AS_APP);

	await test.step("the app keeps the page by itself", async () => {
		await page.goto("/servers");
		await expect
			.poll(
				() =>
					page.evaluate(async () => {
						const kept = await caches.keys();
						const worker = await navigator.serviceWorker.getRegistration("/");
						return Boolean(worker?.active) && kept.length;
					}),
				SLOW
			)
			.toBe(1);
	});

	await context.setOffline(true);
	const title = page.getByRole("heading", { level: 1, name: "You're offline" });
	await test.step("a page without a connection", async () => {
		await page.goto("/forum", { waitUntil: "domcontentloaded" });
		await expect(title).toBeVisible(SLOW);
		await expect(page).toHaveURL("/forum");
		await shootOffline(page);
	});

	await test.step("back online it opens by itself", async () => {
		await context.setOffline(false);
		await expect(title).toHaveCount(0, SLOW);
		await expect(
			page.getByRole("heading", { level: 1, name: "Community Forum" })
		).toBeVisible(SLOW);
	});
	await context.close();
});

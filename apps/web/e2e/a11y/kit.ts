// Shared by the a11y specs: a signed-in page, a page at rest, what has focus.
import type { Browser, BrowserContextOptions, Page } from "@playwright/test";

import { BASE_URL, type SessionRole, storageStateFor } from "../env";
import { routeDemoCdn } from "../fixtures";
import { quietNetwork } from "../quiet-network";

export async function settle(page: Page) {
	await quietNetwork(page, 6000);
	await page.waitForTimeout(300);
}

export async function session(
	browser: Browser,
	role: SessionRole | "signed-out",
	options: BrowserContextOptions = {}
) {
	const context = await browser.newContext({
		baseURL: BASE_URL,
		storageState:
			role === "signed-out"
				? { cookies: [], origins: [] }
				: storageStateFor(role),
		viewport: { height: 900, width: 1440 },
		...options,
	});
	const page = await context.newPage();
	await routeDemoCdn(page);
	return { context, page };
}

export const activeInfo = (page: Page) =>
	page.evaluate(() => {
		const el = document.activeElement;
		return {
			isBody: el === document.body || el === null,
			label: el?.getAttribute("aria-label") ?? "",
			tag: el?.tagName.toLowerCase() ?? "",
			text: (el?.textContent ?? "").trim().slice(0, 80),
		};
	});

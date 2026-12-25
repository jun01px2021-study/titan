// A page is gone once a visitor leaves it (#1819). A listener or an endless
// animation that kept one element kept its whole page, every time: a tab went
// from 140 to 900 MB in twenty page changes. Counts what the tab still holds
// after each round through the same pages, once the browser has cleaned up.
import { type CDPSession, expect, type Page, test } from "@playwright/test";

import { BASE_URL } from "../env";
import { routeDemoCdn } from "../fixtures";

const PAGES = [
	"/market",
	"/leaderboards/career",
	"/events",
	"/arcade",
	"/",
] as const;
/** The first rounds load what stays for good: code, shared stages, menus. */
const FIRST_ROUNDS = 2;
const MORE_ROUNDS = 3;
/** The smallest leak found held 175 elements a visit, a page 1,300 or more. */
const MOST_NEW_NODES = 500;
const MOST_NEW_LISTENERS = 150;

interface Held {
	listeners: number;
	nodes: number;
}

async function held(cdp: CDPSession): Promise<Held> {
	await cdp.send("HeapProfiler.collectGarbage");
	await cdp.send("HeapProfiler.collectGarbage");
	const { metrics } = await cdp.send("Performance.getMetrics");
	const of = (key: string) => metrics.find((m) => m.name === key)?.value ?? 0;
	return { listeners: of("JSEventListeners"), nodes: of("Nodes") };
}

/** Goes there as a link does: the site stays, only the page is new. */
async function goTo(page: Page, path: string) {
	await page.evaluate((to) => {
		const { next } = window as unknown as {
			next: { router: { push: (href: string) => void } };
		};
		next.router.push(to);
	}, path);
	await page.waitForURL((url) => url.pathname === path);
	// The old page can stay in there, hidden, while the new one comes in.
	const title = page.locator("main h1, main h2").filter({ visible: true });
	await expect(title.first()).toBeVisible({ timeout: 20_000 });
	await page.waitForTimeout(700);
}

test("pages a visitor has left are let go (#1819)", async ({ browser }) => {
	test.setTimeout(180_000);
	const context = await browser.newContext({
		baseURL: BASE_URL,
		reducedMotion: "no-preference",
		storageState: { cookies: [], origins: [] },
		viewport: { height: 900, width: 1440 },
	});
	await context.addCookies([
		{ name: "titan-look", url: BASE_URL, value: "accent%3Dtitan%26lite%3Doff" },
	]);
	const page = await context.newPage();
	await routeDemoCdn(page);
	const cdp = await context.newCDPSession(page);
	await cdp.send("Performance.enable");
	await page.goto("/");

	const rounds: Held[] = [];
	for (let round = 0; round < FIRST_ROUNDS + MORE_ROUNDS; round += 1) {
		for (const path of PAGES) {
			await goTo(page, path);
		}
		// Skeletons stop their shimmer a few seconds after they are gone.
		await page.waitForTimeout(6000);
		rounds.push(await held(cdp));
	}

	const start = rounds[FIRST_ROUNDS - 1];
	const end = rounds.at(-1);
	const seen = JSON.stringify(rounds);
	test.info().annotations.push({ description: seen, type: "held" });
	expect(
		(end?.nodes ?? 0) - (start?.nodes ?? 0),
		`elements after each round: ${seen}`
	).toBeLessThan(MOST_NEW_NODES);
	expect(
		(end?.listeners ?? 0) - (start?.listeners ?? 0),
		`listeners after each round: ${seen}`
	).toBeLessThan(MOST_NEW_LISTENERS);
	await context.close();
});

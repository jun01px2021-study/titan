// The campaigns follow each other in one scroll (#1860): a compact bar stays
// while a campaign's steps scroll, the next one takes over, and the list and
// the address go along. Picks, links and Back all get to the right campaign.
import { expect, type Page, type TestInfo, test } from "@playwright/test";

import { forceTheme, type Theme } from "../fixtures";
import { clearRewards, openSession } from "./helpers";

const SIZES = [
	{ height: 900, width: 1440 },
	{ height: 1180, width: 820 },
	{ height: 844, width: 390 },
] as const;
const THEMES: readonly Theme[] = ["light", "dark"];
const PATH = "/contracts/campaign?show=all";
/** Draws the 3D merchant without a graphics card first, which takes seconds. */
const OPEN = { timeout: 25_000 };

const slot = (page: Page, id: string) =>
	page.locator(`[data-campaign="${id}"]`);
const bar = (page: Page, id: string) =>
	slot(page, id).locator("[data-campaign-bar]");
const topOf = (page: Page, id: string) =>
	slot(page, id).evaluate((el) => Math.round(el.getBoundingClientRect().top));
const named = (page: Page) => new URL(page.url()).searchParams.get("set");

/** The campaigns, without the two samples of the page that still loads. */
const listed = (page: Page) =>
	page.locator('[data-campaign]:not([data-campaign^="sample-"])');

/** The campaign the list marks (the wide list, or the strip of phones). */
const marked = (page: Page) =>
	page
		.locator('nav [data-set][aria-current="true"]')
		.filter({ visible: true })
		.getAttribute("data-set");

/**
 * Turns the wheel until the campaign's top is `y` pixels down the screen. A
 * distance that depends on the layout is measured again on every try: the menu
 * folds to its icons just after the page opens, and the cards grow with it.
 */
async function wheelTo(
	page: Page,
	id: string,
	y: number | (() => Promise<number>)
) {
	const size = page.viewportSize();
	const off = async () =>
		(await topOf(page, id)) - (typeof y === "number" ? y : await y());
	await page.mouse.move((size?.width ?? 0) * 0.7, (size?.height ?? 0) / 2);
	await expect(async () => {
		await page.mouse.wheel(0, await off());
		await page.waitForTimeout(250);
		expect(Math.abs(await off())).toBeLessThanOrEqual(3);
		// The first drawing of the 3D merchant can hold the page for this long.
	}).toPass({ timeout: 40_000 });
}

/** Where a campaign's top has to be for its full head to be gone. */
const pastHead = (page: Page, id: string) =>
	slot(page, id).evaluate((el) => {
		const head = el.querySelector("header");
		const { top } = el.getBoundingClientRect();
		return Math.round(top - (head?.getBoundingClientRect().bottom ?? 0)) - 20;
	});

/** The bar is at the very top of the screen, and only this one. */
async function expectPinned(page: Page, id: string) {
	await expect(bar(page, id)).toHaveAttribute("data-campaign-bar", "shown");
	await expect(async () => {
		expect((await bar(page, id).boundingBox())?.y).toBeCloseTo(0, 0);
	}).toPass({ timeout: 5000 });
}

/** The list and the address name the campaign. */
async function expectAt(page: Page, id: string) {
	await expect.poll(() => marked(page)).toBe(id);
	await expect.poll(() => named(page)).toBe(id);
}

/** Sets how many bytes a second the page may load; -1 is no limit. */
async function speedOf(page: Page) {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send("Network.enable");
	return (downloadThroughput: number) =>
		cdp.send("Network.emulateNetworkConditions", {
			downloadThroughput,
			latency: 0,
			offline: false,
			uploadThroughput: -1,
		});
}

async function shoot(page: Page, info: TestInfo, name: string) {
	await page.waitForTimeout(500);
	await page.screenshot({ path: info.outputPath(`${name}.png`) });
}

for (const size of SIZES) {
	test(`campaigns follow each other in one scroll (${size.width})`, async ({
		browser,
	}, info) => {
		test.setTimeout(360_000);
		const { api, page } = await openSession(browser, "user");
		await clearRewards(api);
		await page.setViewportSize(size);
		await page.goto(PATH);
		let ids: string[] = [];
		await expect(async () => {
			ids = await listed(page).evaluateAll((all) =>
				all.map((el) => (el as HTMLElement).dataset.campaign ?? "")
			);
			expect(ids.length).toBeGreaterThan(2);
		}).toPass(OPEN);
		const [one = "", two = ""] = ids;
		const last = ids.at(-1) ?? "";
		const steps = await page.evaluate(() => window.history.length);

		// At the top: the full head, no bar, a plain address.
		await expect(bar(page, one)).toHaveAttribute("data-campaign-bar", "hidden");
		expect(named(page)).toBeNull();

		// Mid-list its bar is pinned.
		await wheelTo(page, one, () => pastHead(page, one));
		await expectPinned(page, one);
		await expectAt(page, one);

		// The end of its card pushes the bar out, and the next one takes over.
		await wheelTo(page, two, 40);
		const end = await slot(page, one).boundingBox();
		const out = await bar(page, one).boundingBox();
		expect((out?.y ?? 0) + (out?.height ?? 0)).toBeLessThanOrEqual(
			(end?.y ?? 0) + (end?.height ?? 0) + 1
		);
		await expectAt(page, two);
		await wheelTo(page, two, () => pastHead(page, two));
		await expectPinned(page, two);
		await expectAt(page, two);
		expect(await page.evaluate(() => window.history.length)).toBe(steps);

		// A pick in the list goes there.
		await page
			.locator(`nav [data-set="${last}"]`)
			.filter({ visible: true })
			.click();
		await expectAt(page, last);
		await expect(slot(page, last)).toBeInViewport();
		expect(await page.evaluate(() => window.history.length)).toBe(steps);

		// A shared link opens its campaign, and Back returns to the same place.
		await page.goto(`/contracts/campaign?show=all&set=${two}`);
		await expect.poll(() => topOf(page, two), OPEN).toBeLessThanOrEqual(17);
		await expect.poll(() => topOf(page, two)).toBeGreaterThanOrEqual(0);
		await expectAt(page, two);
		// The landing holds for a second, then the wheel is the viewer's. Its end
		// is up the screen, with the next campaign under it.
		const deep = await slot(page, two).evaluate((el) =>
			Math.round(350 - el.getBoundingClientRect().height)
		);
		expect(deep).toBeLessThan(0);
		await wheelTo(page, two, deep);
		await page.waitForTimeout(400);
		await page.evaluate(() => {
			const { next } = window as unknown as {
				next: { router: { push: (href: string) => void } };
			};
			next.router.push("/leaderboards/career");
		});
		await page.waitForURL((url) => url.pathname === "/leaderboards/career");
		await expect(page.locator("main h1").first()).toBeVisible(OPEN);
		await page.goBack();
		await expect
			.poll(async () => Math.abs((await topOf(page, two)) - deep), OPEN)
			.toBeLessThanOrEqual(4);
		await expectAt(page, two);
		await page.goForward();
		await page.waitForURL((url) => url.pathname === "/leaderboards/career");
		await page.goBack();
		await expect
			.poll(async () => Math.abs((await topOf(page, two)) - deep), OPEN)
			.toBeLessThanOrEqual(4);

		// The same when the page loads anew and slowly, behind its samples.
		await expectAt(page, two);
		await page.goto("/leaderboards/career");
		const setSpeed = await speedOf(page);
		await setSpeed(20_000);
		await page.goBack({ waitUntil: "commit" });
		await expect
			.poll(async () => Math.abs((await topOf(page, two)) - deep), {
				timeout: 40_000,
			})
			.toBeLessThanOrEqual(4);
		await expectAt(page, two);
		await setSpeed(-1);

		// No wider than the screen.
		const over = await page.evaluate(
			() =>
				document.documentElement.scrollWidth -
				document.documentElement.clientWidth
		);
		expect(over).toBeLessThanOrEqual(0);

		// Proof pictures for the issue.
		for (const theme of THEMES) {
			const { context, page: view } = await openSession(browser, "user");
			await forceTheme(view, theme);
			await view.setViewportSize(size);
			await view.goto(PATH);
			await expect(slot(view, one)).toBeVisible(OPEN);
			await wheelTo(view, one, () => pastHead(view, one));
			await expectPinned(view, one);
			await shoot(view, info, `pinned-${size.width}-${theme}`);
			await wheelTo(view, two, 40);
			await shoot(view, info, `handover-${size.width}-${theme}`);
			await wheelTo(view, two, () => pastHead(view, two));
			await expectPinned(view, two);
			await shoot(view, info, `next-${size.width}-${theme}`);
			await context.close();
		}
	});
}

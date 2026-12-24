// The box round a player's name and tags keeps one width while nobody touches
// the page (#1822). A nameplate is as wide as that box, so with reduced motion
// or the low performance mode it jumped between two widths on every frame.
// A made-up player on the search page, whose answer comes to the browser.
import { type BrowserContext, expect, type Page, test } from "@playwright/test";

import { BASE_URL } from "../env";
import { routeDemoCdn } from "../fixtures";

const NAME = "Plate Tester";
const TAG = "is away";
const WATCH_MS = 3000;

/** Room for the name alone, and for the name with its tag. */
const ROOMS = [
	{ tagShows: false, width: 110 },
	{ tagShows: true, width: 320 },
] as const;

const MODES = [
	{ lite: "off", name: "normal", reducedMotion: "no-preference" },
	{ lite: "off", name: "reduced motion", reducedMotion: "reduce" },
	{ lite: "on", name: "low performance mode", reducedMotion: "no-preference" },
] as const;

/** Answers the search with one player who wears a tag after their name. */
async function answerSearch(context: BrowserContext) {
	await context.route("**/api/core/search?**", (route) =>
		route.fulfill({
			json: {
				sections: [
					{
						items: [
							{
								description: "76561197960265729",
								href: "/u/76561197960265729",
								id: "plate-tester",
								image: null,
								score: 100,
								tags: { back: { color: "ffffff", text: TAG }, front: null },
								title: NAME,
							},
						],
						key: "players",
						title: "Players",
					},
				],
			},
		})
	);
}

/** Every width the name's box is painted at, and the end of what it shows. */
function watchBox(page: Page) {
	return page.evaluate(
		({ ms, name }) =>
			new Promise<{ shown: number; widths: number[] }>((resolve, reject) => {
				const text = [
					...document.querySelectorAll<HTMLElement>("main [data-name-text]"),
				].find((node) => node.textContent === name);
				const box = text?.parentElement?.parentElement;
				if (!(text && box)) {
					reject(new Error("no name box on the page"));
					return;
				}
				const widths = new Set<number>();
				const start = performance.now();
				const look = () => {
					widths.add(Math.round(box.getBoundingClientRect().width));
					if (performance.now() - start < ms) {
						requestAnimationFrame(look);
						return;
					}
					const line = text.getBoundingClientRect();
					const ends = [...box.querySelectorAll("[data-name-tag]")]
						.map((tag) => tag.getBoundingClientRect())
						.filter((tag) => tag.width > 0 && Math.abs(tag.top - line.top) < 1)
						.map((tag) => tag.right);
					resolve({
						shown:
							Math.max(line.right, ...ends) - box.getBoundingClientRect().left,
						widths: [...widths],
					});
				};
				requestAnimationFrame(look);
			}),
		{ ms: WATCH_MS, name: NAME }
	);
}

for (const mode of MODES) {
	test(`a name's box keeps one width, ${mode.name} (#1822)`, async ({
		browser,
	}) => {
		const context = await browser.newContext({
			baseURL: BASE_URL,
			reducedMotion: mode.reducedMotion,
			storageState: { cookies: [], origins: [] },
			viewport: { height: 900, width: 1440 },
		});
		await context.addCookies([
			{
				name: "titan-look",
				url: BASE_URL,
				value: `accent%3Dtitan%26lite%3D${mode.lite}`,
			},
		]);
		await answerSearch(context);
		const page = await context.newPage();
		await routeDemoCdn(page);
		for (const room of ROOMS) {
			await page.goto("/search?q=plate");
			await page.addStyleTag({
				content: `main .truncate:has(> * [data-name-text]) { max-width: ${room.width}px }`,
			});
			await expect(page.locator("main [data-name-text]").first()).toHaveText(
				NAME
			);
			// The room changed after the first fit: a resize fits the names again.
			await page.setViewportSize({ height: 900, width: 1439 });
			await page.setViewportSize({ height: 900, width: 1440 });
			await page.evaluate(() => document.fonts.ready);
			await page.waitForTimeout(500);

			const { shown, widths } = await watchBox(page);
			expect(widths, `widths with ${room.width}px of room`).toHaveLength(1);
			// It ends where the name (or its tag) ends: no empty plate after it.
			expect(Math.abs((widths[0] ?? 0) - shown)).toBeLessThanOrEqual(2);
			const tag = page.locator("main [data-name-tag]").first();
			const tagInSight = await tag.evaluate((node) => {
				const box = node.parentElement?.getBoundingClientRect();
				return node.getBoundingClientRect().top < (box?.bottom ?? 0) - 1;
			});
			expect(tagInSight).toBe(room.tagShows);
		}
		await context.close();
	});
}

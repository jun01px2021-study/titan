// The phone bar and the round button above it stay where they are (titan#2071).
// They left their place on a phone whenever something was wider than the page:
// the browser zoomed out to show it, and `fixed` then meant the bottom of that
// larger page. So each page here also gets a box that is wider than the phone.
import { type Browser, expect, type Page, test } from "@playwright/test";

import { BASE_URL, storageStateFor } from "../env";
import { routeDemoCdn } from "../fixtures";
import { quietNetwork } from "../quiet-network";
import { buildManifest, loadSeedIds } from "../routes";

test.describe.configure({ mode: "default" });

const PHONE = { height: 780, width: 360 };
const BAR = "[data-quiet-bar]";
const MENU = `${BAR} button[aria-label^="Menu"]`;

type Seen = Record<string, { max: number; min: number }>;

/**
 * Runs in the page from its first moment: how far the bar's and the button's
 * bottom edge were from the bottom of what the player sees, in every frame.
 */
function watchPlaces(bar: string) {
	const seen: Seen = {};
	(window as unknown as { __places: Seen }).__places = seen;
	const note = (name: string, value: number) => {
		const old = seen[name];
		seen[name] = {
			max: Math.max(old?.max ?? value, value),
			min: Math.min(old?.min ?? value, value),
		};
	};
	const look = () => {
		const screen = window.visualViewport;
		if (screen) {
			const bottom = screen.offsetTop + screen.height;
			const box = document.querySelector(bar)?.getBoundingClientRect();
			if (box && box.height > 0) {
				note("bar", Math.round(bottom - box.bottom));
				note("bar side", Math.round(box.left - screen.offsetLeft));
			}
			note("zoom", screen.scale);
		}
		requestAnimationFrame(look);
	};
	requestAnimationFrame(look);
}

const IN_PLACE = {
	bar: { max: 0, min: 0 },
	"bar side": { max: 0, min: 0 },
	zoom: { max: 1, min: 1 },
};

/** The longest move of the finger in one go. */
const STROKE = 350;

/** How far down the page the top of what the player sees is. */
const placeOnPage = (page: Page) =>
	page.evaluate(() => Math.round(window.visualViewport?.pageTop ?? 0));

async function openPhone(
	browser: Browser,
	role: "admin" | "user",
	options: { reducedMotion?: "no-preference" | "reduce" } = {}
) {
	const context = await browser.newContext({
		...options,
		baseURL: BASE_URL,
		hasTouch: true,
		isMobile: true,
		storageState: storageStateFor(role),
		viewport: PHONE,
	});
	const page = await context.newPage();
	await routeDemoCdn(page);
	await page.addInitScript(watchPlaces, BAR);
	const touch = await context.newCDPSession(page);
	const point = (type: "touchEnd" | "touchMove" | "touchStart", y?: number) =>
		touch.send("Input.dispatchTouchEvent", {
			touchPoints: y === undefined ? [] : [{ x: PHONE.width / 2, y }],
			type,
		});
	/** A finger moves the page down (below 0) or up; a test that moves nothing fails. */
	const swipe = async (distance: number) => {
		const from = await placeOnPage(page);
		for (let left = Math.abs(distance); left > 0; left -= STROKE) {
			const length = Math.min(left, STROKE) * Math.sign(distance);
			const start = distance < 0 ? STROKE + 200 : 200;
			await point("touchStart", start);
			for (let step = 1; step <= 10; step += 1) {
				await point("touchMove", start + (length * step) / 10);
				await page.waitForTimeout(16);
			}
			await point("touchEnd");
			await page.waitForTimeout(100);
		}
		const moved = expect.poll(() => placeOnPage(page), {
			message: `the page after a swipe of ${distance} from ${from}`,
		});
		await (distance < 0
			? moved.toBeGreaterThan(from)
			: moved.toBeLessThan(from));
		// A tap on a page that still rolls only stops it.
		await expect(async () => {
			const place = await placeOnPage(page);
			await page.waitForTimeout(200);
			expect(await placeOnPage(page)).toBe(place);
		}).toPass({ timeout: 10_000 });
	};
	return { context, page, swipe };
}

async function expectInPlace(page: Page, when: string) {
	const places = await page.evaluate(
		() => (window as unknown as { __places: Seen }).__places
	);
	expect(places, when).toEqual(IN_PLACE);
}

/** Something on the page that is wider than the phone, and room to scroll. */
async function addWideBox(page: Page) {
	await page.evaluate(() => {
		const box = document.createElement("div");
		box.dataset.wideBox = "";
		box.style.cssText = "width:900px;height:2000px";
		document.querySelector("main")?.append(box);
	});
	await expect(page.locator("[data-wide-box]")).toBeAttached();
}

async function openAndCloseMenu(page: Page) {
	const menu = page.locator(MENU);
	await menu.tap();
	await expect(menu).toHaveAttribute("aria-expanded", "true");
	// The drawer listens to the keyboard once it is up.
	await expect(async () => {
		await page.keyboard.press("Escape");
		await expect(menu).toHaveAttribute("aria-expanded", "false", {
			timeout: 1000,
		});
	}).toPass({ timeout: 10_000 });
	// A finger on a drawer that still slides away does not move the page.
	await expect(page.getByRole("dialog")).toHaveCount(0);
}

const PLACES = [
	{ next: "/feed", path: "/forum", role: "user" },
	{ next: "/admin/users", path: "/admin", role: "admin" },
] as const;

for (const { next, path, role } of PLACES) {
	test(`the phone bar stays at the bottom of ${path} with a box wider than the phone`, async ({
		browser,
	}) => {
		const { context, page, swipe } = await openPhone(browser, role);
		await page.goto(path);
		await quietNetwork(page, 5000);
		await expect(page.locator(BAR)).toBeVisible();
		await addWideBox(page);
		await swipe(-600);
		await swipe(300);
		await expectInPlace(page, "after scrolling");

		await openAndCloseMenu(page);
		await swipe(-300);
		await expectInPlace(page, "after the menu");

		await page.goto(next);
		await quietNetwork(page, 5000);
		await page.goBack();
		await quietNetwork(page, 5000);
		await addWideBox(page);
		await swipe(-600);
		await expectInPlace(page, "after Back");
		await page.goForward();
		await quietNetwork(page, 5000);
		await addWideBox(page);
		await swipe(-400);
		await expectInPlace(page, "after Forward");
		await context.close();
	});
}

test("the round post button stays above the phone bar beside a wide box", async ({
	browser,
}) => {
	const { context, page, swipe } = await openPhone(browser, "user");
	await page.goto("/feed");
	await quietNetwork(page, 5000);
	const button = page.locator("[data-post-button]");
	await expect(button).toBeInViewport({ ratio: 1 });
	const before = await button.boundingBox();
	await addWideBox(page);
	await swipe(-600);
	await swipe(200);
	await expect(button).toBeInViewport({ ratio: 1 });
	await expect.poll(() => button.boundingBox()).toEqual(before);
	await context.close();
});

/** The page is as wide as the phone, no wider. */
async function expectNoWider(page: Page) {
	await expect
		.poll(() => page.evaluate(() => document.documentElement.scrollWidth))
		.toBe(PHONE.width);
}

// The tape stands still under reduced motion and whenever it is out of view
// (rest-off-screen.css): the page then got as wide as all of its sales.
for (const reducedMotion of ["no-preference", "reduce"] as const) {
	test(`the market's tape of sales never widens the page while it stands still (${reducedMotion})`, async ({
		browser,
	}) => {
		const { context, page, swipe } = await openPhone(browser, "user", {
			reducedMotion,
		});
		await page.goto("/market");
		await quietNetwork(page, 5000);
		const tape = page.locator(".market-tape-row");
		await expect(tape).toBeVisible();
		await swipe(-1200);
		await expect(tape).not.toBeInViewport();
		await expect(tape).toHaveCSS("animation-name", "none");
		await expectNoWider(page);
		await expectInPlace(page, "with the tape out of view");
		await swipe(1200);
		await expectInPlace(page, "back at the top");
		await context.close();
	});
}

test("the ranges of the statistics fit the phone", async ({ browser }) => {
	const { context, page } = await openPhone(browser, "user");
	await page.goto("/stats");
	await quietNetwork(page, 5000);
	for (const name of ["Players", "Games"]) {
		await page.locator("main").getByRole("tab", { name }).first().tap();
		await expectNoWider(page);
	}
	await context.close();
});

test("text you type on a phone is 16px or larger, so an iPhone does not zoom in", async ({
	browser,
}) => {
	test.setTimeout(180_000);
	const thread = buildManifest(loadSeedIds()).find(
		({ pattern }) => pattern === "/forum/thread/[id]"
	);
	const { context, page } = await openPhone(browser, "admin");
	for (const path of [
		"/feed",
		"/forum/new",
		thread?.path ?? "/forum/thread",
		"/arcade/crash/fair",
		"/market/posts/new",
		"/support/report/player",
		"/admin/users",
	]) {
		await page.goto(path);
		await quietNetwork(page, 5000);
		const small = await page.evaluate(() =>
			[
				...document.querySelectorAll<HTMLElement>(
					"input, textarea, select, [contenteditable='true']"
				),
			]
				.filter((field) => {
					const box = field.getBoundingClientRect();
					const kind = field.getAttribute("type") ?? "text";
					return (
						box.width > 1 &&
						box.height > 1 &&
						!["checkbox", "color", "file", "radio", "range"].includes(kind)
					);
				})
				.map((field) => ({
					name: field.getAttribute("aria-label") ?? field.id,
					size: Number.parseFloat(getComputedStyle(field).fontSize),
				}))
				.filter(({ size }) => size < 16)
		);
		expect(small, path).toEqual([]);
	}
	await context.close();
});

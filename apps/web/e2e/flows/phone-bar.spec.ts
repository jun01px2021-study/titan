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
	const swipe = async (distance: number) => {
		await touch.send("Input.synthesizeScrollGesture", {
			gestureSourceType: "touch",
			speed: 1600,
			x: PHONE.width / 2,
			y: PHONE.height / 2,
			yDistance: distance,
		});
	};
	return { context, page, swipe };
}

async function expectInPlace(page: Page, when: string) {
	const places = await page.evaluate(
		() => (window as unknown as { __places: Seen }).__places
	);
	expect(places, when).toEqual(IN_PLACE);
}

/** Something on the page that is wider than the phone. */
async function addWideBox(page: Page) {
	await page.evaluate(() => {
		const box = document.createElement("div");
		box.dataset.wideBox = "";
		box.style.cssText = "width:900px;height:40px";
		document.querySelector("main")?.append(box);
	});
	await expect(page.locator("[data-wide-box]")).toBeAttached();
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

test("the market's tape of sales never widens the page while it stands still", async ({
	browser,
}) => {
	const { context, page, swipe } = await openPhone(browser, "user", {
		reducedMotion: "reduce",
	});
	await page.goto("/market");
	await quietNetwork(page, 5000);
	await expect(page.locator(".market-tape-view")).toBeVisible();
	await swipe(-600);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
		PHONE.width
	);
	await expectInPlace(page, "on the market");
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

// Pictures in Feed posts (#743). Players link pictures from any host
// (Discord, Tenor, imgur...), and the released launcher's window CSP blocked
// all but titan's own, so picture posts showed only their author line. The
// browser mock has no CSP of its own, so these tests put the window's real
// `img-src` (src-tauri/tauri.conf.json) on the page: a host the launcher
// blocks fails them. The pictures themselves are served here, no network.
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { open, seriousViolations, watch } from "./helpers";

const read = (path: string) => readFileSync(new URL(path, import.meta.url));
const WINDOW_IMG_SRC = (
	JSON.parse(read("../src-tauri/tauri.conf.json").toString()) as {
		app: { security: { csp: { "img-src": string } } };
	}
).app.security.csp["img-src"];
/** The rule of the released 0.2.6 launcher, which hid these pictures. */
const OLD_IMG_SRC = "'self' data: https://media.titan.tf";

const PICTURE = read("../public/extras/main-menu/shots/1.webp");
const DISCORD = "https://media.discordapp.net/attachments/1/2/upward.png";
const TENOR = "https://media1.tenor.com/m/a/speed.gif";
const TITAN = "https://media.titan.tf/posts/crest.webp";
const GONE = "https://i.imgur.com/gone.png";

/** The page as the launcher's window loads it: its `img-src`, these pictures. */
async function serve(page: Page, imgSrc: string) {
	await page.route(
		(url) => url.hostname === "localhost" && url.pathname === "/",
		async (route) => {
			const response = await route.fetch();
			const headers = {
				...response.headers(),
				"content-security-policy": `img-src ${imgSrc}`,
			};
			await route.fulfill({ headers, response });
		}
	);
	for (const src of [DISCORD, TENOR, TITAN]) {
		await page.route(src, (route) =>
			route.fulfill({ body: PICTURE, contentType: "image/webp" })
		);
	}
	await page.route(GONE, (route) => route.fulfill({ status: 404 }));
}

const picture = (page: Page, src: string) => page.locator(`img[src="${src}"]`);
/**
 * The card around a picture of the post's card stack: it takes the press (the
 * picture itself lets presses through), and the front one opens the viewer.
 */
const card = (page: Page, src: string) =>
	page.locator(".ps-card", { has: picture(page, src) });

/**
 * The Feed opens on Trending, which leaves out posts nobody liked yet, as the
 * picture posts are: read them on Recent, where every post shows.
 */
async function openPictureFeed(page: Page) {
	await open(page, "feed", ["no-auto-update", "feed-pictures"]);
	const recent = page
		.getByRole("tablist", { name: "Show in the feed" })
		.getByRole("tab", { name: "Recent" });
	await recent.click();
	await expect(recent).toHaveAttribute("aria-selected", "true");
}

async function expectLoaded(page: Page, src: string) {
	await picture(page, src).scrollIntoViewIfNeeded();
	await expect(picture(page, src)).toBeVisible();
	await expect
		.poll(() =>
			picture(page, src).evaluate(
				(img: HTMLImageElement) => img.complete && img.naturalWidth
			)
		)
		.toBeGreaterThan(0);
}

for (const theme of ["light", "dark"] as const) {
	test(`${theme}: Feed pictures from any https host load`, async ({ page }) => {
		const problems = watch(page);
		await page.addInitScript((value) => {
			localStorage.setItem("theme", value);
		}, theme);
		await serve(page, WINDOW_IMG_SRC);
		await openPictureFeed(page);

		for (const src of [DISCORD, TENOR, TITAN]) {
			await expectLoaded(page, src);
		}
		// A dead link says so and offers a retry: never an empty post.
		const retry = page.getByRole("button", {
			name: "Picture didn't load. Try again",
		});
		await expect(retry).toHaveCount(1);
		await expect(picture(page, GONE)).toBeHidden();
		await retry.click();
		await expect(retry).toBeVisible();

		await picture(page, DISCORD).scrollIntoViewIfNeeded();
		const shots = process.env.SHOTS_DIR;
		if (shots) {
			await page.screenshot({ path: `${shots}/743-${theme}-feed.png` });
		}
		// The site's own picture viewer.
		await card(page, DISCORD).click();
		await expect(page.getByRole("dialog")).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(page.getByRole("dialog")).toHaveCount(0);

		expect(await seriousViolations(page)).toEqual([]);
		// Only the dead link may complain; a blocked host logs a CSP error.
		// (A page served through page.route has no vite live-reload socket.)
		const harness = [GONE, "404", "WebSocket", "[vite]"];
		const others = problems.filter((p) => !harness.some((h) => p.includes(h)));
		expect(others).toEqual([]);
	});
}

test("pictures start at the text's left edge and use the post's width", async ({
	page,
}) => {
	await serve(page, WINDOW_IMG_SRC);
	await openPictureFeed(page);
	await expectLoaded(page, TITAN);
	const text = page.getByText("Our crest for the Thunder Mountain opening.");
	const words = await text.boundingBox();
	const one = await card(page, TITAN).boundingBox();
	expect(Math.abs((one?.x ?? 0) - (words?.x ?? 999))).toBeLessThanOrEqual(1);
	expect((one?.y ?? 999) - (words?.y ?? 0) - (words?.height ?? 0)).toBeLessThan(
		16
	);

	// Two pictures: the front one as large as one alone, both inside its width.
	await expectLoaded(page, DISCORD);
	const front = await card(page, DISCORD).boundingBox();
	const behind = await card(page, TENOR).boundingBox();
	expect(Math.abs((front?.x ?? 0) - (one?.x ?? 999))).toBeLessThanOrEqual(1);
	expect(
		Math.abs((front?.width ?? 0) - (one?.width ?? 999))
	).toBeLessThanOrEqual(2);
	expect(behind?.x ?? 0).toBeGreaterThanOrEqual((front?.x ?? 999) - 1);
	expect(behind?.y ?? 999).toBeLessThan(front?.y ?? 0);
});

test("a picture that failed shows after a retry, and opens", async ({
	page,
}) => {
	await serve(page, WINDOW_IMG_SRC);
	await openPictureFeed(page);
	// Post pictures load as they come near the screen: go to the post first.
	await page
		.locator("article", { has: page.locator('a[href$="/activity/pp3"]') })
		.scrollIntoViewIfNeeded();
	const retry = page.getByRole("button", {
		name: "Picture didn't load. Try again",
	});
	await retry.scrollIntoViewIfNeeded();
	await expect(retry).toBeVisible();

	await page.unroute(GONE);
	await page.route(GONE, (route) =>
		route.fulfill({ body: PICTURE, contentType: "image/webp" })
	);
	await retry.click();
	await expectLoaded(page, GONE);
	await expect(retry).toHaveCount(0);
	await card(page, GONE).click();
	await expect(page.getByRole("dialog")).toBeVisible();
});

test("under the old window rule the same picture is blocked", async ({
	page,
}) => {
	const problems = watch(page);
	await serve(page, OLD_IMG_SRC);
	await openPictureFeed(page);
	await expectLoaded(page, TITAN);
	await expect(picture(page, DISCORD)).toBeHidden();
	await expect
		.poll(() => problems.some((p) => p.includes("Content Security Policy")))
		.toBe(true);
});

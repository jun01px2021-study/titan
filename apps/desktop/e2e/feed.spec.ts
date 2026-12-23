// The Feed (#677): the website's own feed components drawn by the launcher,
// every call through `site_api` (src/site/mock-api.ts in the browser).
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { open, seriousViolations, watch } from "./helpers";

const FIRST_POST = "Uber ready on the second point, who is pushing?";
const TRENDING_URL = /[?&]tab=trending#feed$/u;
const RECENT_URL = /[?&]tab=recent#feed$/u;
const PLAYERS_URL = /[?&]tab=players#feed$/u;
const NEWS_URL = /[?&]tab=news#feed$/u;
const card = (page: Page, text: string) =>
	page.locator("article").filter({ hasText: text });

async function shot(page: Page, name: string) {
	const shots = process.env.SHOTS_DIR;
	if (shots) {
		await page.screenshot({ path: `${shots}/677-${name}.png` });
	}
}

test("Feed is drawn by the launcher, beside the sidebar", async ({ page }) => {
	const problems = watch(page);
	await open(page, "home", ["no-auto-update", "signed-in"]);
	const nav = page.getByRole("navigation", { name: "Pages" });
	await nav.getByRole("button", { name: "Feed" }).click();
	await expect(page.getByRole("heading", { level: 1 })).toHaveText("Feed");
	await expect(page.getByText(FIRST_POST)).toBeVisible();
	await expect(page.locator("[data-mock-site]")).toHaveCount(0);
	const post = await page.getByText(FIRST_POST).boundingBox();
	const side = await page.locator("#app-sidebar").boundingBox();
	expect(post && side && post.x >= side.x + side.width).toBe(true);
	expect(await seriousViolations(page)).toEqual([]);
	expect(problems).toEqual([]);
});

test("signed out, the composer asks to sign in", async ({ page }) => {
	await open(page, "feed", ["no-auto-update"]);
	await expect(page.getByText(FIRST_POST)).toBeVisible();
	await expect(page.locator("#compose")).toHaveCount(0);
});

const tab = (page: Page, name: string) =>
	page
		.getByRole("tablist", { name: "Show in the feed" })
		.getByRole("tab", { name });

test("the tab stays in the address, Back returns to the one before", async ({
	page,
}) => {
	const problems = watch(page);
	await open(page, "feed", ["no-auto-update", "signed-in"]);
	await expect(tab(page, "For You")).toHaveAttribute("aria-selected", "true");
	await expect(page.getByText(FIRST_POST)).toBeVisible();

	await tab(page, "Trending").click();
	await expect(tab(page, "Trending")).toHaveAttribute("aria-selected", "true");
	await expect(page).toHaveURL(TRENDING_URL);
	await tab(page, "Recent").click();
	await expect(page).toHaveURL(RECENT_URL);

	await page.goBack();
	await expect(tab(page, "Trending")).toHaveAttribute("aria-selected", "true");
	expect(problems).toEqual([]);
	// The feed loads its menus and dialogs in quiet moments, so a reload can
	// always cut one off. Those requests are no fault of the page.
	await page.reload();
	await expect(tab(page, "Trending")).toHaveAttribute("aria-selected", "true");
	expect(problems.filter((p) => !p.endsWith("net::ERR_ABORTED"))).toEqual([]);
});

test("signed out, the feed starts at Trending", async ({ page }) => {
	await open(page, "feed", ["no-auto-update"]);
	await expect(tab(page, "Trending")).toHaveAttribute("aria-selected", "true");
	await expect(tab(page, "For You")).toHaveCount(0);
	await expect(page.getByText(FIRST_POST)).toBeVisible();
});

test("the filter narrows Recent, pressing Recent shows it all", async ({
	page,
}) => {
	const problems = watch(page);
	await open(page, "feed", ["no-auto-update", "signed-in"]);
	await page.getByRole("button", { name: "Filter posts" }).click();
	const menu = page.getByRole("menu");
	await expect(menu.getByRole("menuitemradio")).toHaveText([
		"Everything",
		"Following",
		"Players",
		"News",
	]);
	await shot(page, "filter");
	expect(await seriousViolations(page, "[role=menu]")).toEqual([]);
	await menu.getByRole("menuitemradio", { name: "Players" }).click();
	await expect(menu).toHaveCount(0);
	await expect(page).toHaveURL(PLAYERS_URL);
	await expect(tab(page, "Recent")).toHaveAttribute("aria-selected", "true");
	await expect(
		page.getByRole("button", { name: "Filter posts: Players" })
	).toBeVisible();

	await tab(page, "Recent").click();
	await expect(page).toHaveURL(RECENT_URL);
	await expect(
		page.getByRole("button", { exact: true, name: "Filter posts" })
	).toBeVisible();
	expect(problems).toEqual([]);
});

test.describe("on a phone-wide screen with touch", () => {
	test.use({ hasTouch: true, viewport: { height: 740, width: 390 } });

	test("the filter opens as a drawer and closes on a pick", async ({
		page,
	}) => {
		await open(page, "feed", ["no-auto-update", "signed-in"]);
		await page.getByRole("button", { name: "Filter posts" }).tap();
		const drawer = page.getByRole("dialog", { name: "Recent posts" });
		await expect(drawer).toBeVisible();
		await shot(page, "filter-phone");
		const box = await drawer.boundingBox();
		expect(box?.height ?? 999).toBeLessThan(740 * 0.6);
		await drawer.getByRole("button", { name: "News" }).tap();
		await expect(drawer).toHaveCount(0);
		await expect(page).toHaveURL(NEWS_URL);
	});
});

for (const theme of ["light", "dark"] as const) {
	test(`${theme}: like, comment and post as the launcher's account`, async ({
		page,
	}) => {
		const problems = watch(page);
		await page.addInitScript((value) => {
			localStorage.setItem("theme", value);
		}, theme);
		await open(page, "feed", ["no-auto-update", "signed-in"]);
		const first = card(page, FIRST_POST);
		await expect(first).toBeVisible();
		await shot(page, `${theme}-feed`);

		// The heart toggles; the count is a button of its own (#800).
		const like = first.getByRole("button", { exact: true, name: "Like" });
		await like.click();
		await expect(
			first.getByRole("button", { exact: true, name: "Unlike" })
		).toBeVisible();
		await expect(first.locator("[data-like-count]")).toContainText("5");

		await first.getByRole("button", { name: "Comments" }).click();
		const box = page.getByRole("textbox", { name: "Comment" });
		await box.fill("On my way with the kritz.");
		await page.getByRole("button", { name: "Post comment" }).click();
		await expect(page.getByText("On my way with the kritz.")).toBeVisible();
		await shot(page, `${theme}-comment`);
		await page.keyboard.press("Escape");

		const editor = page.locator("#compose [contenteditable='true']");
		await editor.click();
		await page.keyboard.type("Hello from the launcher");
		await page
			.locator("#compose")
			.getByRole("button", { name: "Post", exact: true })
			.click();
		// The first post of the day asks to agree to the posting rules.
		const rules = page.getByRole("dialog", { name: "Posting rules" });
		const posted = card(page, "Hello from the launcher");
		await expect(rules.or(posted)).toBeVisible();
		if (await rules.isVisible()) {
			await rules.getByRole("button", { name: "Agree and post" }).click();
		}
		await expect(posted).toBeVisible();
		await shot(page, `${theme}-posted`);
		expect(problems).toEqual([]);
	});
}

// The site's own posts are banners in the website's stylesheets, not bare text
// with an empty picture beside it.
for (const theme of ["light", "dark"] as const) {
	test(`${theme}: an announcement looks like it does on titan.tf`, async ({
		page,
	}) => {
		await page.addInitScript((value) => {
			localStorage.setItem("theme", value);
		}, theme);
		await open(page, "feed", ["no-auto-update"]);
		const banner = page.locator(".ann", { hasText: "Break the safe" });
		await banner.scrollIntoViewIfNeeded();
		await expect(banner).toBeVisible();
		// The feed shows the strip banner; the site rounds it to 1rem.
		await expect(banner).toHaveAttribute("data-tier", "strip");
		await expect(banner).toHaveCSS("border-radius", "16px");
		const box = await banner.boundingBox();
		expect(box?.height ?? 999).toBeLessThan(260);
		await shot(page, `${theme}-announcement`);
	});
}

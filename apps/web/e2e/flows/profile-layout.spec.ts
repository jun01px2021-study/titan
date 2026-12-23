// Your profile your way (#1613), end to end as the seeded `user`: pick and
// order the Featured Items, put the sections in order, and what another player
// (`user2`) then sees, on a computer and a phone. The end puts the automatic
// items and the default order back, so parallel flows and re-runs see the same
// data. On a hand-started (workflow_dispatch) CI run it also attaches 1440 and
// 390 shots, light and dark, as close proof.
import { createHash } from "node:crypto";

import {
	type Browser,
	expect,
	type Locator,
	type Page,
	type TestInfo,
	test,
} from "@playwright/test";

import { BASE_URL, type SessionRole, storageStateFor } from "../env";
import { forceTheme, routeDemoCdn, type Theme } from "../fixtures";
import { quietNetwork } from "../quiet-network";
import { type Api, me, openSession } from "./helpers";

test.describe.configure({ mode: "default" });

const SHOTS =
	process.env.GITHUB_EVENT_NAME === "workflow_dispatch" ||
	process.env.E2E_PROOF_SHOTS === "1";

interface View {
	phone: boolean;
	theme: Theme;
	width: number;
}

const DESKTOP: View = { phone: false, theme: "light", width: 1440 };
const PHONE: View = { phone: true, theme: "light", width: 390 };
const VIEWS: View[] = [
	DESKTOP,
	{ ...DESKTOP, theme: "dark" },
	PHONE,
	{ ...PHONE, theme: "dark" },
];

const ITEMS = "/api/me/featured-items";
const SECTIONS = "/api/me/profile-sections";

interface Item {
	head?: unknown;
	id: string;
	name: string;
}

async function openView(browser: Browser, role: SessionRole, view: View) {
	const context = await browser.newContext({
		baseURL: BASE_URL,
		hasTouch: view.phone,
		isMobile: view.phone,
		storageState: storageStateFor(role),
		viewport: { height: view.phone ? 844 : 900, width: view.width },
	});
	const page = await context.newPage();
	await routeDemoCdn(page);
	// A gift waiting for the seeded account opens a window over the page.
	await page.route("**/api/inventory/found", (route) =>
		route.fulfill({ json: { items: [] } })
	);
	await forceTheme(page, view.theme);
	return { context, page };
}

async function settle(page: Page) {
	await quietNetwork(page, 5000);
	await page.waitForTimeout(400);
}

async function shoot(page: Page, info: TestInfo, what: string, view: View) {
	if (!SHOTS) {
		return;
	}
	await settle(page);
	const body = await page.screenshot();
	const name = `1613-${what}-${view.width}-${view.theme}.png`;
	await info.attach(name, { body, contentType: "image/png" });
	const sha1 = createHash("sha1").update(body).digest("hex");
	process.stdout.write(`1613-shot ${name} ${sha1}\n`);
}

/** The titles of the left column's cards, top to bottom. */
const titlesOf = (page: Page) =>
	page
		.getByRole("complementary")
		.filter({ hasText: "Featured Items" })
		.locator('[data-slot="card-title"]');

/** The place of a card in the left column. */
const placeOf = async (page: Page, title: string) =>
	(await titlesOf(page).allInnerTexts()).indexOf(title);

const dialogOf = (page: Page, name: string) =>
	page.getByRole("dialog", { name });

/** Opens an editor; the button does nothing until the page is hydrated. */
async function openEditor(page: Page, button: string, title: string) {
	const dialog = dialogOf(page, title);
	await expect(async () => {
		if (!(await dialog.isVisible())) {
			await page.getByRole("button", { name: button }).click();
		}
		await expect(dialog).toBeVisible({ timeout: 3000 });
	}).toPass({ timeout: 20_000 });
	// The opening motion moves the rows.
	await page.waitForTimeout(600);
	return dialog;
}

/** One pull of a row by its grip onto another, with a finger on a phone. */
async function pull(page: Page, row: Locator, onto: Locator, view: View) {
	await onto.scrollIntoViewIfNeeded();
	await row.scrollIntoViewIfNeeded();
	const from = await row.locator(".cursor-grab").boundingBox();
	const to = await onto.boundingBox();
	if (!(from && to)) {
		throw new Error("A row to drag is not on the page");
	}
	const x = from.x + from.width / 2;
	const y = from.y + from.height / 2;
	const end = to.y + 2;
	const steps = Array.from({ length: 10 }, (_, i) => y + ((end - y) * i) / 9);
	if (!view.phone) {
		await page.mouse.move(x, y);
		await page.mouse.down();
		for (const at of steps) {
			await page.mouse.move(x, at);
		}
		await page.mouse.up();
		return;
	}
	const cdp = await page.context().newCDPSession(page);
	const touch = (type: "touchEnd" | "touchMove" | "touchStart", at?: number) =>
		cdp.send("Input.dispatchTouchEvent", {
			touchPoints: at === undefined ? [] : [{ x, y: at }],
			type,
		});
	await touch("touchStart", y);
	for (const at of steps) {
		await touch("touchMove", at);
	}
	await touch("touchEnd");
	await cdp.detach();
}

/** Drags a row to the top; a long list on a phone takes more than one pull. */
async function dragToTop(page: Page, rows: Locator, id: string, view: View) {
	const row = rows.and(page.locator(`[data-row="${id}"]`));
	await expect(async () => {
		await pull(page, row, rows.first(), view);
		await expect(rows.first()).toHaveAttribute("data-row", id, {
			timeout: 1000,
		});
	}).toPass({ timeout: 20_000 });
}

const reset = async (api: Api) => {
	expect((await api.send("PUT", ITEMS, { items: [] })).status).toBe(200);
	expect((await api.send("PUT", SECTIONS, { order: [] })).status).toBe(200);
};

/** Three items of the player whose names are theirs alone. */
async function threeItems(api: Api): Promise<Item[]> {
	const { body } = await api.get<{ choices: Item[] }>(ITEMS);
	const count = (name: string) =>
		body.choices.filter((item) => item.name === name).length;
	const items = body.choices
		.slice(0, 40)
		.filter((item) => !item.head && count(item.name) === 1)
		.slice(0, 3);
	expect(items).toHaveLength(3);
	return items;
}

async function featuredFor(api: Api, steamId: string) {
	const { body } = await api.get<{ featuredItems: Item[] }>(
		`/api/social/profiles/${steamId}`
	);
	return body.featuredItems.map((item) => item.id);
}

for (const view of [DESKTOP, PHONE]) {
	test(`a player orders their featured items and profile sections (${view.width})`, async ({
		browser,
	}) => {
		test.setTimeout(180_000);
		const { api, context: apiContext } = await openSession(browser, "user");
		const visitor = await openSession(browser, "user2");
		const { steamId } = (await me(api)).profile;
		await reset(api);
		const { context, page } = await openView(browser, "user", view);
		const guest = await openView(browser, "user2", view);
		try {
			const automatic = await featuredFor(visitor.api, steamId);
			const [a, b, c] = (await threeItems(api)) as [Item, Item, Item];
			await page.goto(`/u/${steamId}`);
			// Right under the Playing card, which has no title.
			await expect(titlesOf(page).first()).toHaveText("Featured Items");

			// 1. Pick three, then drag the last one to the top.
			const items = await openEditor(
				page,
				"Edit featured items",
				"Featured items"
			);
			for (const item of [a, b, c]) {
				await items
					.locator("button[aria-pressed]")
					.filter({ has: page.getByText(item.name, { exact: true }) })
					.click();
			}
			const picked = items.getByRole("list", { name: "Picked, in order" });
			await expect(picked.locator("[data-row]")).toHaveCount(3);
			// A long name is cut short, not the buttons after it.
			expect(
				await picked.evaluate((list) => list.scrollWidth - list.clientWidth)
			).toBeLessThanOrEqual(0);
			await dragToTop(page, picked.locator("[data-row]"), c.id, view);
			await items.getByRole("button", { exact: true, name: "Save" }).click();
			await expect(items).toBeHidden();
			expect(await featuredFor(visitor.api, steamId)).toEqual([
				c.id,
				a.id,
				b.id,
			]);

			// 2. Drag Status to the top, and Medals up by its button.
			const sections = await openEditor(
				page,
				"Reorder sections",
				"Reorder sections"
			);
			await dragToTop(page, sections.locator("[data-row]"), "status", view);
			await sections.getByRole("button", { name: "Move Medals up" }).click();
			await sections.getByRole("button", { exact: true, name: "Save" }).click();
			await expect(sections).toBeHidden();
			await expect(titlesOf(page).first()).toHaveText("Status");

			// 3. Another player sees it, after a reload and Back and Forward too.
			const seen = async () => {
				const titles = titlesOf(guest.page);
				await expect(titles.nth(0)).toHaveText("Status");
				await expect(titles.nth(1)).toHaveText("Featured Items");
				expect(await placeOf(guest.page, "Medals")).toBeLessThan(
					await placeOf(guest.page, "Badges")
				);
			};
			await guest.page.goto("/activity");
			await guest.page.goto(`/u/${steamId}`);
			await seen();
			await expect(
				guest.page.getByRole("button", { name: "Reorder sections" })
			).toHaveCount(0);
			await guest.page.reload();
			await seen();
			await guest.page.goBack();
			await guest.page.goForward();
			await seen();

			// 4. Reset puts the default order back; no pick is the automatic set.
			const again = await openEditor(
				page,
				"Reorder sections",
				"Reorder sections"
			);
			await again.getByRole("button", { name: "Reset to default" }).click();
			await again.getByRole("button", { exact: true, name: "Save" }).click();
			await expect(again).toBeHidden();
			await expect(titlesOf(page).first()).toHaveText("Featured Items");
			const auto = await openEditor(
				page,
				"Edit featured items",
				"Featured items"
			);
			await auto.getByRole("button", { name: "Use automatic" }).click();
			await expect(auto).toBeHidden();
			expect(await featuredFor(visitor.api, steamId)).toEqual(automatic);
		} finally {
			await reset(api);
			await context.close();
			await guest.context.close();
			await apiContext.close();
			await visitor.context.close();
		}
	});
}

test("pictures of the profile and its two editors", async ({
	browser,
}, info) => {
	test.skip(!SHOTS, "close proof, on a hand-started run");
	test.setTimeout(240_000);
	const { api, context: apiContext } = await openSession(browser, "user");
	const { steamId } = (await me(api)).profile;
	const items = (await threeItems(api)).map((item) => item.id);
	try {
		for (const view of VIEWS) {
			await reset(api);
			const own = await openView(browser, "user", view);
			const guest = await openView(browser, "user2", view);
			const column = (page: Page) => titlesOf(page).first();
			await own.page.goto(`/u/${steamId}`);
			await column(own.page).scrollIntoViewIfNeeded();
			await shoot(own.page, info, "default-order", view);
			await api.send("PUT", ITEMS, { items });
			await openEditor(own.page, "Edit featured items", "Featured items");
			await shoot(own.page, info, "items-editor", view);
			await own.page.keyboard.press("Escape");
			await expect(dialogOf(own.page, "Featured items")).toBeHidden();
			await openEditor(own.page, "Reorder sections", "Reorder sections");
			await shoot(own.page, info, "sections-editor", view);
			await api.send("PUT", SECTIONS, {
				order: ["status", "medals", "featured-items"],
			});
			await guest.page.goto(`/u/${steamId}`);
			await expect(column(guest.page)).toHaveText("Status");
			await column(guest.page).scrollIntoViewIfNeeded();
			await shoot(guest.page, info, "visitor-own-order", view);
			await own.context.close();
			await guest.context.close();
		}
	} finally {
		await reset(api);
		await apiContext.close();
	}
});

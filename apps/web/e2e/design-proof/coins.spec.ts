// Coin items (#1925): Credits and Gems are the 3D coin of the coinflip page in
// the inventory, the shop and the market. In a list the coin stands still until
// the mouse is on it; in the item's window it turns; with reduced motion never.
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { expect, type Locator, type Page, test } from "@playwright/test";

import { BASE_URL, ROLE_USERS, SCREENSHOT_DIR } from "../env";
import { runId } from "../flows/helpers";
import { SLOW } from "../social-proof/kit";
import { inDatabase } from "../two-step/kit";
import { enter, shoot } from "./kit";

const SHOTS = join(SCREENSHOT_DIR, "design-proof");
/** The shop keeps its list for 30 seconds, the market for 15. */
const LISTED = { timeout: 120_000 };

interface CoinItem {
	/** A copy to put on the market. */
	forSale: string;
	id: string;
	/** The copy that stays in the backpack. */
	kept: string;
	name: string;
}

/** The demo catalogue has no currency items: two of them, two copies each. */
const MAKE_COINS = `
	const { grantItems } = await import("./src/services/inventory/items");
	const owner = { steamId: user.steamId, userId: String(user._id) };
	const made = [];
	for (const [name, image] of [
		["Credits " + process.env.RUN, "images/items/credits_medium.png"],
		["Gems " + process.env.RUN, "images/items/gems.png"],
	]) {
		const item = await db.StoreItemModel.create({
			description: "A coin for the walk of the coin items.",
			image,
			name,
			price: 100,
			quality: "Mythic",
			type: "Trail",
		});
		const id = String(item._id);
		const copies = [];
		for (let i = 0; i < 2; i += 1) {
			const [copy] = await grantItems(owner, id, 1, undefined, {
				cause: { origin: "unknown" },
			});
			copies.push(String(copy));
		}
		made.push({ forSale: copies[0], id, kept: copies[1], name });
	}
	console.log("coins=" + JSON.stringify(made));
`;
const RETIRE_COINS = `
	await db.StoreItemModel.updateMany(
		{ name: { $in: ["Credits " + process.env.RUN, "Gems " + process.env.RUN] } },
		{ $set: { retiredAt: new Date() } }
	);
`;
const MADE = /^coins=(.+)$/m;

const run = runId();
const forRun = { KEY: ROLE_USERS.user, RUN: run };

function makeCoins(): CoinItem[] {
	const said = inDatabase("make coin items", MAKE_COINS, forRun);
	return JSON.parse(MADE.exec(said)?.[1] ?? "[]");
}

test.afterAll(() => {
	inDatabase("take the coin items off sale", RETIRE_COINS, forRun);
});

/** The coin drawn over this item's picture. */
const coinOf = (where: Locator, name: string) =>
	where.locator(`[data-coin]:has(img[alt*="${name}"])`).first();

const expectStill = (coin: Locator) =>
	expect(coin).not.toHaveAttribute("data-live", /.*/, SLOW);

/** It is drawn live, and the drawing changes. */
async function expectTurning(coin: Locator) {
	await expect(coin).toHaveAttribute("data-live", "", SLOW);
	const drawn = () =>
		coin
			.locator("canvas")
			.evaluate((canvas) => (canvas as HTMLCanvasElement).toDataURL());
	const before = await drawn();
	await expect.poll(drawn, SLOW).not.toBe(before);
}

/** Off every tile, and off the side menu: that opens under the mouse. */
const leave = (page: Page) => page.mouse.move(700, 4);

/**
 * The mouse on the coin of a page that stands still: when the side menu closes,
 * the whole page moves over, and the coin away from under the mouse.
 */
async function pointAt(page: Page, coin: Locator) {
	await leave(page);
	await expect(async () => {
		const before = await coin.boundingBox();
		await page.waitForTimeout(1000);
		expect(await coin.boundingBox()).toEqual(before);
	}).toPass(SLOW);
	await coin.hover();
}

/** Opens a list until the item is in it. */
async function openList(page: Page, path: string, name: string) {
	const coin = coinOf(page.getByRole("main"), name);
	await expect(async () => {
		await page.goto(path);
		await expect(coin).toBeVisible({ timeout: 10_000 });
	}).toPass(LISTED);
	return coin;
}

/** Still in the list, turning under the mouse, still again after it. */
async function walkList(page: Page, path: string, name: string, shot: string) {
	const coin = await openList(page, path, name);
	await expectStill(coin);
	await shoot(page, shot, coin);
	await pointAt(page, coin);
	await expectTurning(coin);
	mkdirSync(SHOTS, { recursive: true });
	await page.screenshot({ path: join(SHOTS, `${shot}-hover.png`) });
	await leave(page);
	await expectStill(coin);
}

test("coins turn under the mouse and in the item's window", async ({
	browser,
}) => {
	test.setTimeout(600_000);
	const [credits, gems] = makeCoins();
	if (!(credits && gems)) {
		throw new Error("the coin items were not made");
	}
	const { api, context, page } = await enter(browser, "user");
	// A slow machine must not switch low performance mode on by itself.
	await context.addCookies([
		{
			name: "titan-look",
			url: BASE_URL,
			value: "accent%3Dtitan%26lite%3Doff",
		},
	]);
	const listed = await api.send("POST", "/api/market/listings", {
		inventoryItemId: credits.forSale,
		price: 1.25,
	});
	expect(listed.status).toBeLessThan(300);

	const list = `q=${run}`;
	await walkList(page, `/inventory/me?${list}`, credits.name, "1925-inventory");
	await walkList(page, `/shop?${list}`, gems.name, "1925-shop");
	await walkList(page, `/market?${list}`, credits.name, "1925-market");

	await page.goto(`/inventory/me?inspect=${credits.kept}`);
	const dialog = page.getByRole("dialog");
	await expectTurning(coinOf(dialog, credits.name));
	await shoot(page, "1925-inventory-window");
	await page.goto(`/shop?item=${gems.id}`);
	await expectTurning(coinOf(dialog, gems.name));
	await shoot(page, "1925-shop-window");
	await page.goto(`/market/${credits.id}`);
	await expectTurning(coinOf(page.getByRole("main"), credits.name));
	await shoot(page, "1925-market-item");

	await page.emulateMedia({ reducedMotion: "reduce" });
	const coin = await openList(page, `/inventory/me?${list}`, credits.name);
	await pointAt(page, coin);
	// Longer than a coin needs to start; it has loaded its code before.
	await page.waitForTimeout(5000);
	await expectStill(coin);
	await page.goto(`/inventory/me?inspect=${credits.kept}`);
	const inWindow = coinOf(dialog, credits.name);
	await expect(inWindow).toBeVisible(SLOW);
	await page.waitForTimeout(5000);
	await expectStill(inWindow);
	await context.close();
});

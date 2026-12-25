// The arcade page's cards say how each game stands (#2044): with a flip, a pot
// and a crop of the player's own, and for a visitor. What a card says is held
// against what the game's own page reads.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { ArcadeOverview } from "@hype/contracts/arcade-overview";
import type { JackpotCurrent } from "@hype/contracts/coinflip";
import type { FarmState } from "@hype/contracts/farm";
import { sleighSeason } from "@hype/contracts/sleigh-season";
import {
	type Browser,
	expect,
	type Locator,
	type Page,
	test,
} from "@playwright/test";

import { BASE_URL, ROLE_USERS, SCREENSHOT_DIR } from "../env";
import { forceTheme } from "../fixtures";
import { inDatabase } from "../two-step/kit";
import { enter, giveCoins } from "./kit";

const SHOTS = join(SCREENSHOT_DIR, "design-proof");
const WIDTHS = [390, 820, 1440] as const;
const SLOW = { timeout: 30_000 };
const STAKE = 7;

const ADULT = `
	await db.UserModel.collection.updateMany(
		{ _id: user._id },
		{ $set: { ageBracket: "18plus" } }
	);
`;

/** The game's card in the grid, not the banner of the farm above it. */
const card = (page: Page, game: string) =>
	page
		.locator(`main a[href="/arcade/${game}"]:not(.tf-teaser)`)
		.filter({ has: page.locator("img") });

/** The cards whose picture's plate runs past the card's edge. */
const cutOff = (cards: Locator) =>
	cards.evaluate((grid) =>
		[...grid.children].flatMap((link) => {
			const plate = link.querySelector('[data-slot="card-action"]');
			const edge = link.getBoundingClientRect().right;
			return plate && plate.getBoundingClientRect().right > edge
				? [link.getAttribute("href")]
				: [];
		})
	);

/** Every card, light and dark, on a phone, an iPad and a desktop. */
async function shootCards(page: Page, name: string) {
	mkdirSync(SHOTS, { recursive: true });
	const cards = card(page, "daily").locator("..");
	for (const theme of ["dark", "light"] as const) {
		await forceTheme(page, theme);
		for (const width of WIDTHS) {
			await page.setViewportSize({ height: 1180, width });
			await page.goto("/arcade");
			await expect(card(page, "lottery")).toContainText("Lottery #", SLOW);
			await page.waitForTimeout(500);
			await cards.screenshot({
				animations: "disabled",
				path: join(SHOTS, `${name}-${theme}-${width}.png`),
			});
			expect(await cutOff(cards)).toEqual([]);
			// No card is wider than its column.
			expect(
				await page.evaluate(
					() => document.documentElement.scrollWidth - window.innerWidth
				)
			).toBeLessThanOrEqual(0);
		}
	}
}

const visitor = async (browser: Browser) =>
	(await browser.newContext({ baseURL: BASE_URL })).newPage();

test("arcade cards: a player's own numbers and the open rounds", async ({
	browser,
}) => {
	test.setTimeout(240_000);
	inDatabase("confirm the age", ADULT, { KEY: ROLE_USERS.user });
	giveCoins("user");
	const { api, page } = await enter(browser, "user");
	const flip = await api.send("POST", "/api/coinflip/coinflips", {
		coins: STAKE,
		side: 1,
	});
	expect(flip.status).toBeLessThan(300);
	const pot = await api.get<JackpotCurrent>("/api/coinflip/jackpot/current");
	const put = await api.send(
		"POST",
		`/api/coinflip/jackpot/rounds/${pot.body.round.round}/deposit`,
		{ coins: STAKE }
	);
	expect(put.status).toBeLessThan(300);
	await api.send("POST", "/api/farm/plant", { bed: 0, cropId: "pumpkin" });

	// No game that is on fails to answer. The sleigh run is on in December only.
	const off = sleighSeason(new Date()).open ? [] : ["sleigh"];
	const seen = await api.get<ArcadeOverview>("/api/casino/overview");
	expect(
		Object.entries(seen.body).flatMap(([game, part]) => (part ? [] : [game]))
	).toEqual(off);
	await page.goto("/arcade");
	await expect(card(page, "coinflips")).toContainText("to join", SLOW);
	await expect(card(page, "jackpot")).toContainText("you are in", SLOW);
	const { crops } = (await api.get<FarmState>("/api/farm")).body;
	const ripe = crops.filter(({ need }) => need === 0).length;
	const farm = crops.length === 0 ? "Plant a crop." : "water tank";
	await expect(card(page, "farm")).toContainText(farm);
	if (ripe > 0) {
		await expect(card(page, "farm")).toContainText("ready to harvest");
	}
	await shootCards(page, "arcade-player");

	const outside = await visitor(browser);
	await outside.goto("/arcade");
	await expect(card(outside, "farm")).toContainText("Sign in", SLOW);
	await expect(card(outside, "coinflips")).toContainText("to join");
	await expect(card(outside, "jackpot")).not.toContainText("you are in");
	await shootCards(outside, "arcade-visitor");
});

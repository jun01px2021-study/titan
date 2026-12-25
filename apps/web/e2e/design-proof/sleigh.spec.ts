// Smissmas Sleigh Run (#2046), the arcade game of every December: a run in the
// page from its button to its result, and a full run the server flies again,
// with its place and its pay there after a reload and never given twice.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import {
	SLEIGH_ERRORS,
	type SleighFinishResult,
	type SleighLeaderboard,
	type SleighRunView,
} from "@hype/contracts/sleigh";
import { flyRun } from "@hype/contracts/sleigh-pilot";
import { sleighMs } from "@hype/contracts/sleigh-replay";
import { sleighDay, sleighSeason } from "@hype/contracts/sleigh-season";
import { type Browser, expect, type Page, test } from "@playwright/test";

import { BASE_URL, SCREENSHOT_DIR } from "../env";
import { forceTheme } from "../fixtures";
import { openSession } from "../flows/helpers";
import { enter } from "./kit";

const PATH = "/arcade/sleigh";
const SHOTS = join(SCREENSHOT_DIR, "design-proof");
const SCREENS = [
	{ height: 844, touch: true, width: 390 },
	{ height: 1180, touch: true, width: 820 },
	{ height: 900, touch: false, width: 1440 },
] as const;
const SLOW = { timeout: 45_000 };

const isOpen = () => sleighSeason(new Date()).open;

async function shoot(page: Page, name: string) {
	mkdirSync(SHOTS, { recursive: true });
	await page.screenshot({ path: join(SHOTS, `sleigh-${name}.png`) });
}

/** A run from the button to the result, steered a little. */
async function flyInPage(
	browser: Browser,
	{ height, touch, width }: (typeof SCREENS)[number],
	theme: "dark" | "light"
) {
	const { page } = await openSession(browser, "user", { touch });
	await forceTheme(page, theme);
	await page.setViewportSize({ height, width });
	await page.goto(PATH);
	const start = page.getByRole("button", { name: "Fly today's route" });
	await expect(start).toBeEnabled(SLOW);
	const at = `${theme}-${width}`;
	await shoot(page, `start-${at}`);
	// Nothing is wider than the screen.
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth - window.innerWidth
		)
	).toBeLessThanOrEqual(0);
	await start.click();
	const pause = page.getByRole("button", { name: "Pause" });
	await expect(pause).toBeVisible();
	await page.waitForTimeout(3000);
	await shoot(page, `run-${at}`);
	await pause.click();
	await expect(page.getByRole("heading", { name: "Paused" })).toBeVisible();
	await shoot(page, `paused-${at}`);
	await page.getByRole("button", { name: "Resume" }).click();
	// Nobody steers: a rocket or a tower ends the run, or it reaches the tree.
	await expect(page.getByRole("button", { name: "Fly again" })).toBeVisible({
		timeout: 170_000,
	});
	await expect(page.getByText(/Saved\.|New best/u).first()).toBeVisible(SLOW);
	await shoot(page, `result-${at}`);
	await page.getByRole("button", { name: "Close" }).click();
	await expect(start).toBeVisible();
	await page.screenshot({
		fullPage: true,
		path: join(SHOTS, `sleigh-page-${at}.png`),
	});
}

for (const screen of SCREENS) {
	for (const theme of ["dark", "light"] as const) {
		test(`sleigh: a run in the page, ${theme} ${screen.width}`, async ({
			browser,
		}) => {
			test.skip(!isOpen(), "the game is open in December only");
			test.setTimeout(300_000);
			await flyInPage(browser, screen, theme);
		});
	}
}

test("sleigh: a full run counts once and is still there after a reload", async ({
	browser,
}) => {
	test.skip(!isOpen(), "the game is open in December only");
	test.setTimeout(300_000);
	const { api, page } = await enter(browser, "user");
	const day = sleighDay(new Date());
	const started = await api.send<SleighRunView>("POST", "/api/sleigh/runs", {
		day,
		mode: "daily",
	});
	expect(started.status).toBe(201);
	const { id, seed } = started.body;
	const { game, moves } = flyRun(seed);
	const finish = `/api/sleigh/runs/${id}/finish`;

	// The game is on the arcade page while its run is flown.
	await page.goto("/arcade");
	const card = page.locator(`main a[href="${PATH}"]`).first();
	await expect(card).toContainText("Smissmas Sleigh Run", SLOW);

	// A run cannot end before it was flown.
	await page.waitForTimeout(sleighMs(moves.ticks));
	const done = await api.send<SleighFinishResult>("POST", finish, moves);
	expect(done.status).toBe(200);
	expect(done.body.score).toBe(game.score);
	expect(done.body.delivered).toBe(game.delivered);
	expect(done.body.play).not.toBeNull();
	expect(done.body.place.today).not.toBeNull();

	// The same run again is not a second run.
	const again = await api.send<{ error: { code: string } }>(
		"POST",
		finish,
		moves
	);
	expect(again.status).toBe(409);
	expect(JSON.stringify(again.body)).toContain(SLEIGH_ERRORS.finished);

	const board = await api.get<SleighLeaderboard>("/api/sleigh/leaderboard");
	expect(board.body.today?.me?.score).toBeGreaterThanOrEqual(game.score);
	expect(board.body.season.me?.score).toBeGreaterThanOrEqual(game.score);
	const points = (board.body.today?.me?.score ?? 0).toLocaleString("en-US");
	await page.goto(PATH);
	const table = page.getByRole("table");
	await expect(table).toContainText(points, SLOW);
	await page.reload();
	await expect(table).toContainText(points, SLOW);
	await expect(table).toContainText("You");
	await page.goto("/arcade");
	await expect(card).toContainText(points, SLOW);
	await shoot(page, "card-1440");
});

test("sleigh: a visitor can fly, and is asked to sign in", async ({
	browser,
}) => {
	test.skip(!isOpen(), "the game is open in December only");
	test.setTimeout(240_000);
	const context = await browser.newContext({ baseURL: BASE_URL });
	const page = await context.newPage();
	await page.goto(PATH);
	const start = page.getByRole("button", { name: "Random route" });
	await expect(start).toBeEnabled(SLOW);
	await start.click();
	await expect(page.getByText(/get on the leaderboard/u)).toBeVisible({
		timeout: 170_000,
	});
	await shoot(page, "visitor");
	await context.close();
});

test("sleigh: closed from January to November", async ({ browser }) => {
	test.skip(isOpen(), "the game is open now");
	const { api, page } = await enter(browser, "user");
	const refused = await api.send("POST", "/api/sleigh/runs", { mode: "free" });
	expect(refused.status).toBe(409);
	await page.goto(PATH);
	await expect(page.getByText("Flies again on 1 December")).toBeVisible(SLOW);
	await expect(page.getByRole("button", { name: /route/u })).toHaveCount(0);
	await shoot(page, "closed");
	await page.goto("/arcade");
	await expect(page.locator(`a[href="${PATH}"]`)).toHaveCount(0);
});

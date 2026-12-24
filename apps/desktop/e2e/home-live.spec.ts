// Home's "Live now" row (#892, #944) against the browser mock (mock-live.ts,
// shaped like GET /api/play/live): Legend of the day, Daily raid and
// Community goal in that order, the same content as titan.tf/servers, Join
// to the best server, a quiet day without the row, and the container layout
// (one, two or three columns). LIVE_SHOTS saves screenshots for the issue.
import { expect, type Locator, type Page, test } from "@playwright/test";

import { open, seriousViolations, watch } from "./helpers";

const shots = process.env.LIVE_SHOTS;
const THEMES = ["light", "dark"] as const;
const DESKTOP = { height: 900, width: 1440 };
const WIDE = { height: 900, width: 1600 };
const NARROW = { height: 860, width: 520 };
const SIZES = [
	["desktop", DESKTOP],
	["narrow", NARROW],
] as const;
/** sea3 (mock-servers.ts): MvM, runs the raid, has seats; its alias is a host. */
const BEST = "Titan SEA #3 — MvM";
const BEST_TARGET = "sea3.titan.tf:27015";

const pickTheme = (page: Page, theme: string) =>
	page.addInitScript((value) => localStorage.setItem("theme", value), theme);

const row = (page: Page) => page.getByRole("region", { name: "Live now" });
const legend = (page: Page) =>
	row(page).getByRole("article", { name: "Legend of the day: Eightsheer" });
const raid = (page: Page) =>
	row(page).getByRole("article", { name: "Daily raid: x1000" });
const goal = (page: Page) =>
	row(page).getByRole("article", { name: "Community goal: Damage Tanks" });

async function boxOf(target: Locator) {
	const box = await target.boundingBox();
	if (!box) {
		throw new Error("element is not visible");
	}
	return box;
}

async function openHome(page: Page, mocks: string[] = []) {
	await open(page, "home", ["no-auto-update", ...mocks]);
	await expect(
		page.getByRole("region", { name: "Live servers" }).getByText(/live now/u)
	).toBeVisible();
}

test.describe("home live row", () => {
	test.use({ viewport: DESKTOP });

	test("three cards in order, as on titan.tf/servers", async ({ page }) => {
		const problems = watch(page);
		await openHome(page);
		const cards = row(page).getByRole("article");
		await expect(cards).toHaveCount(3);
		await expect(cards.nth(0)).toHaveAttribute(
			"aria-label",
			"Legend of the day: Eightsheer"
		);
		await expect(cards.nth(1)).toHaveAttribute(
			"aria-label",
			"Daily raid: x1000"
		);
		await expect(cards.nth(2)).toHaveAttribute(
			"aria-label",
			"Community goal: Damage Tanks"
		);

		// Legend: solid red Awake chip, phase, numeral, health, next legend.
		const boss = legend(page);
		const awake = boss.getByText("Awake", { exact: true });
		await expect(awake).toBeVisible();
		await expect(awake).toHaveCSS("color", "rgb(255, 255, 255)");
		await expect(boss.getByText("Armour", { exact: true })).toBeVisible();
		await expect(boss.getByText("Legend IV", { exact: true })).toBeVisible();
		const health = boss.getByRole("progressbar", {
			name: "Eightsheer: health left",
		});
		await expect(health).toHaveAttribute("aria-valuetext", "99.9% health left");
		await expect(boss.getByText("4,993,491 of 5,000,000")).toBeVisible();
		await expect(boss.getByText("99.9%", { exact: true })).toBeVisible();
		await expect(
			boss.getByText(/^Next legend in 4 h 1[1-3] min$/u)
		).toBeVisible();
		await expect(boss.getByRole("button", { name: "Fight" })).toBeVisible();

		// Join is the row's only brand (cyan) button.
		const join = boss.getByRole("button", {
			name: `Join a legend server: ${BEST}`,
		});
		await expect(join).toHaveClass(/(^| )bg-brand( |$)/u);
		await expect(row(page).locator(".bg-brand")).toHaveCount(1);

		// Raid: picture, chip, multiplier and servers, ends in.
		const today = raid(page);
		await expect(
			today.getByText("Daily raid 2X", { exact: true })
		).toBeVisible();
		await expect(
			today.getByText(/^2X gems and XP on 2 servers · ends in 14 h \d+ min$/u)
		).toBeVisible();
		await expect(
			today.getByRole("button", { name: `Join the daily raid: ${BEST}` })
		).toBeVisible();

		// Goal: progress, reward, players and ends in on two lines, Open goal.
		const week = goal(page);
		await expect(
			week.getByRole("progressbar", {
				name: "Damage Tanks: community progress",
			})
		).toHaveAttribute("aria-valuetext", "20.6% done");
		await expect(week.getByText("20,561,862 of 100,000,000")).toBeVisible();
		await expect(week.getByText("20.6%", { exact: true })).toBeVisible();
		await expect(week.getByText("Chest", { exact: true })).toBeVisible();
		await expect(week.getByText("Legendary", { exact: true })).toBeVisible();
		await expect(week.getByText("for everyone who helps")).toBeVisible();
		await expect(week.getByText("18,206", { exact: true })).toBeVisible();
		await expect(week.getByText("your points", { exact: true })).toBeVisible();
		const players = week.getByText("57 players", { exact: true });
		const ends = week.getByText(/^ends in 3 d 14 h$/u);
		await expect(players).toBeVisible();
		await expect(ends).toBeVisible();
		expect((await boxOf(ends)).y).toBeGreaterThan((await boxOf(players)).y);
		await expect(week.getByRole("button", { name: "Open goal" })).toBeVisible();

		// Nothing says "soon".
		await expect(row(page).getByText(/soon/iu)).toHaveCount(0);
		expect(problems).toEqual([]);
	});

	test("the reward opens its item card on hover, a click and Enter (#1113)", async ({
		page,
	}) => {
		await openHome(page);
		const reward = goal(page).getByRole("button", { name: /^Chest/u });
		const card = page.getByRole("dialog", { name: "Chest" });
		await reward.hover();
		await expect(card).toBeVisible();
		await expect(
			card.getByText("Open this chest to obtain a random item from the game.")
		).toBeVisible();
		await page.mouse.move(0, 0);
		await expect(card).toHaveCount(0);
		await reward.press("Enter");
		await expect(card).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(card).toHaveCount(0);
	});

	test("Join connects to the best legend server, as Quick connect does", async ({
		page,
	}) => {
		await openHome(page);
		await legend(page)
			.getByRole("button", { name: `Join a legend server: ${BEST}` })
			.click();
		await expect(page.locator("html")).toHaveAttribute(
			"data-mock-joined",
			BEST_TARGET
		);
	});

	test("raid Join connects to the best raid server", async ({ page }) => {
		await openHome(page);
		await raid(page)
			.getByRole("button", { name: `Join the daily raid: ${BEST}` })
			.click();
		await expect(page.locator("html")).toHaveAttribute(
			"data-mock-joined",
			BEST_TARGET
		);
	});

	test("no servers: no legend Join, the raid offers See servers", async ({
		page,
	}) => {
		await open(page, "home", ["no-auto-update", "no-servers"]);
		await expect(legend(page)).toBeVisible();
		await expect(legend(page).getByRole("button")).toHaveText(["Fight"]);
		await expect(row(page).locator(".bg-brand")).toHaveCount(0);
		// The feed's own count of raid servers.
		await expect(
			raid(page).getByText(/^2X gems and XP on 5 servers · ends in /u)
		).toBeVisible();
		await raid(page).getByRole("button", { name: "See servers" }).click();
		await expect(page.locator("[data-mock-site]")).toHaveText(
			"titan.tf/servers"
		);
	});

	test("a quiet day: no row and no gap", async ({ page }) => {
		await openHome(page, ["live-none"]);
		await expect(page.getByTestId("home-live")).toHaveCount(0);
		await expect(row(page)).toHaveCount(0);
	});
});

test.describe("home live row layout", () => {
	test("wide: three columns, the legend the widest", async ({ page }) => {
		await page.setViewportSize(WIDE);
		await openHome(page);
		const [a, b, c] = await Promise.all([
			boxOf(legend(page)),
			boxOf(raid(page)),
			boxOf(goal(page)),
		]);
		expect(Math.abs(a.y - b.y)).toBeLessThan(1);
		expect(Math.abs(b.y - c.y)).toBeLessThan(1);
		expect(a.x).toBeLessThan(b.x);
		expect(b.x).toBeLessThan(c.x);
		expect(a.width).toBeGreaterThan(b.width * 1.2);
	});

	test("narrow: one column, Join and the goal's two lines whole", async ({
		page,
	}) => {
		await page.setViewportSize(NARROW);
		await openHome(page);
		const [a, b, c] = await Promise.all([
			boxOf(legend(page)),
			boxOf(raid(page)),
			boxOf(goal(page)),
		]);
		expect(Math.abs(a.x - b.x)).toBeLessThan(1);
		expect(Math.abs(b.x - c.x)).toBeLessThan(1);
		expect(a.y).toBeLessThan(b.y);
		expect(b.y).toBeLessThan(c.y);
		const ends = goal(page).getByText(/^ends in /u);
		await ends.scrollIntoViewIfNeeded();
		const text = await boxOf(ends);
		const button = await boxOf(
			goal(page).getByRole("button", { name: "Open goal" })
		);
		expect(text.x + text.width).toBeLessThanOrEqual(button.x);
	});
});

test.describe("home live row: themes", () => {
	for (const theme of THEMES) {
		for (const [size, viewport] of SIZES) {
			test(`${theme}, ${size}: no serious axe violations`, async ({ page }) => {
				await pickTheme(page, theme);
				await page.setViewportSize(viewport);
				await openHome(page);
				await expect(row(page).getByRole("article")).toHaveCount(3);
				expect(
					await seriousViolations(page, '[data-testid="home-live"]')
				).toEqual([]);
				if (shots) {
					await expect(page.locator("#splash")).toHaveCount(0);
					await page.waitForLoadState("networkidle");
					await page.screenshot({
						path: `${shots}/944-mock-${size}-${theme}.png`,
					});
					await row(page).screenshot({
						animations: "disabled",
						path: `${shots}/944-mock-${size}-${theme}-row.png`,
					});
				}
			});
		}
	}
});

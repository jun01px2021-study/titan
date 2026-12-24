// Guild contracts on the Contracts page's Guild tab and on the guild's own page
// (#1655): an owner picks one, pins it, and works on it until the weekly cap.
// After each step the pin, the player's progress and the points must be the
// same after Back and Forward. On a hand-started (workflow_dispatch) run it
// also attaches shots, as close proof.
import { execFileSync } from "node:child_process";
import { join } from "node:path";

import {
	expect,
	type Locator,
	type Page,
	type TestInfo,
	test,
} from "@playwright/test";

import { ROLE_USERS, WEB_DIR } from "../env";
import { forceTheme } from "../fixtures";
import { quietNetwork } from "../quiet-network";
import { type Api, clearRewards, openSession, runId } from "./helpers";

const SHOTS =
	process.env.GITHUB_EVENT_NAME === "workflow_dispatch" ||
	process.env.E2E_PROOF_SHOTS === "1";

const VIEWS = [
	{ size: { height: 900, width: 1440 }, theme: "dark" },
	{ size: { height: 844, width: 390 }, theme: "light" },
] as const;

/** The guild `user2` owns, with 7 members (seed-demo/sections/guilds.ts). */
const GUILD = "IRON";
/** A goal of 700 for 7 members; one member adds at most a fifth of it. */
const CAP = 140;
/** Long enough for a page to answer a press; some requests here never end. */
const SETTLE_MS = 2000;
/** Another tab brings its own 3D merchant, slow without a graphics card. */
const TAB_CHANGE = { timeout: 20_000 };

const GUILD_TAB = /\/contracts\/guild(\?|$)/u;
const MARKET = /\/contracts\/market(\?|$)/u;

/** What a game server does in real life (src/scripts/test-contract.ts). */
function testContract(...args: string[]): void {
	execFileSync(
		"bun",
		["src/scripts/test-contract.ts", "--user", ROLE_USERS.user2, ...args],
		{
			cwd: join(WEB_DIR, "..", "server"),
			encoding: "utf8",
			env: { ...process.env, HYPE_TEST_SESSIONS: "true" },
		}
	);
}

async function look(page: Page, info: TestInfo, what: string) {
	if (!SHOTS) {
		return;
	}
	await quietNetwork(page, SETTLE_MS);
	await info.attach(`${what}.png`, {
		body: await page.screenshot({ fullPage: true }),
		contentType: "image/png",
	});
}

const boardTab = (page: Page, name: string) =>
	page
		.getByRole("navigation", { name: "Contract types" })
		.getByRole("link", { name });

/** On offer on the open tab. "Your contracts" over the tabs is not part of it. */
const cardOf = (page: Page, name: string) =>
	page
		.getByRole("list", { exact: true, name: "Contracts" })
		.getByRole("article", { exact: true, name });

/** The guild's own card, not one of the player's finished runs under it. */
const pickOf = (page: Page, name: string) =>
	page
		.getByRole("region", { name: "Guild contracts" })
		.getByRole("article", { exact: true, name });

interface Stand {
	/** Over the tasks: not taken, on it, or done. */
	caption: string;
	pinned: boolean;
	/** The player's points on this contract, stopped at the cap. */
	points: number;
	/** The one task's count, of 5. */
	progress: number;
}

/** The card says all of `stand`. */
async function stands(page: Page, name: string, stand: Stand) {
	const card = pickOf(page, name);
	await expect(card.getByText(stand.caption)).toBeVisible();
	await expect(
		card
			.getByRole("listitem")
			.filter({ hasText: "+100 points" })
			.getByRole("progressbar")
	).toHaveAttribute("aria-valuenow", String(stand.progress));
	await expect(
		card.getByRole("progressbar", {
			name: `Your share: ${stand.points} points. Cap ${CAP}.`,
		})
	).toBeVisible();
	await expect(
		card.getByRole("button", {
			exact: true,
			name: `${stand.pinned ? "Unpin" : "Pin"} ${name}`,
		})
	).toHaveAttribute("aria-pressed", String(stand.pinned));
}

/** The week's own numbers over the cards: every pick of the week together. */
async function weekAddsUp(page: Page, api: Api) {
	const week = await api.get<{
		contracts: { cap: number; mine: { counted: number } }[];
	}>(`/api/guilds/${GUILD}/contracts`);
	const { contracts } = week.body;
	const mine = contracts.reduce((sum, c) => sum + c.mine.counted, 0);
	const cap = contracts.reduce((sum, c) => sum + c.cap, 0);
	await expect(
		page
			.locator('dl[aria-label="This week"] > div')
			.filter({ hasText: "Your points, up to your weekly cap" })
			.locator("dd")
	).toHaveText(new RegExp(`^${mine}\\s*/\\s*${cap}$`, "u"));
}

test.describe("guild contracts", () => {
	// One player and one guild, so one view after the other.
	test.describe.configure({ mode: "serial" });
	for (const { size, theme } of VIEWS) {
		const at = `${size.width}-${theme}`;
		test(`a guild contract is picked, pinned and worked on, ${at} (#1655)`, async ({
			browser,
		}, info) => {
			test.setTimeout(240_000);
			const touch = size.width < 768;
			const name = `Guild job ${runId()}`;
			const { api, context, page } = await openSession(browser, "user2", {
				touch,
			});
			const press = (target: Locator) =>
				touch ? target.tap() : target.click();
			const open = async (path = "/contracts/guild") => {
				await clearRewards(api);
				await page.goto(path);
				await quietNetwork(page, SETTLE_MS);
			};
			/** On the Guild tab, and still so after Back and Forward. */
			const holds = async (now: Stand) => {
				const here = async () => {
					await expect(page).toHaveURL(GUILD_TAB, TAB_CHANGE);
					await stands(page, name, now);
					await weekAddsUp(page, api);
				};
				const away = async () => {
					await expect(page).toHaveURL(MARKET, TAB_CHANGE);
					await expect(cardOf(page, name)).toHaveCount(0);
				};
				await here();
				await press(boardTab(page, "Market"));
				await away();
				await page.goBack();
				await here();
				await page.goForward();
				await away();
				await page.goBack();
				await here();
			};
			/** The answer to a press that posts to one of the contract's calls. */
			const posted = async (what: "claim" | "take", target: Locator) => {
				const answered = page.waitForResponse(
					(r) =>
						r.request().method() === "POST" &&
						r.url().endsWith(`/${what}`) &&
						r.url().includes("/api/progression/hub/contracts/")
				);
				await press(target);
				expect((await answered).ok()).toBe(true);
			};
			// Both with the card's own buttons: the Guild tab is the only place.
			const take = async () => {
				const button = { exact: true, name: "Take contract" };
				await press(pickOf(page, name).getByRole("button", button));
				const sure = page
					.getByRole("alertdialog")
					.filter({ hasText: `Take ${name}?` });
				await posted("take", sure.getByRole("button", button));
				await expect(
					pickOf(page, name).getByRole("button", { name: "Giving up?" })
				).toBeVisible();
			};
			const claim = () =>
				posted(
					"claim",
					pickOf(page, name).getByRole("button", { name: "Claim Reward" })
				);
			await page.setViewportSize(size);
			await forceTheme(page, theme);

			// Pick it off the list: on the card, not taken by the player yet.
			testContract("--name", name);
			await open();
			await press(page.getByRole("button", { name: "Pick a contract" }));
			const pool = page.getByRole("dialog", { name: "Pick a guild contract" });
			await pool.getByLabel("Search contracts").fill(name);
			const picked = page.waitForResponse(
				(r) =>
					r.request().method() === "POST" &&
					r.url().endsWith(`/api/guilds/${GUILD}/contracts`)
			);
			await press(
				pool.getByRole("button", { exact: true, name: `Pick ${name}` })
			);
			const answer = await picked;
			expect(answer.ok()).toBe(true);
			const week = (await answer.json()) as {
				contracts: { contractId: string; name: string }[];
			};
			const contractId = String(
				week.contracts.find((c) => c.name === name)?.contractId
			);
			await expect(pool).toBeHidden();
			const stand: Stand = {
				caption: "Not started yet",
				pinned: false,
				points: 0,
				progress: 0,
			};
			await holds(stand);

			// Pin it, unpin it, and pin it again.
			for (const pinned of [true, false, true]) {
				const saved = page.waitForResponse((r) =>
					r.url().endsWith(`/contracts/${contractId}/pin`)
				);
				await press(
					pickOf(page, name).getByRole("button", {
						exact: true,
						name: `${stand.pinned ? "Unpin" : "Pin"} ${name}`,
					})
				);
				expect((await saved).ok()).toBe(true);
				stand.pinned = pinned;
				await holds(stand);
			}

			// Take it and do 2 of 5: 40 of the run's 100 points.
			await take();
			testContract("--progress", "2");
			await open();
			Object.assign(stand, {
				caption: "Your progress",
				points: 40,
				progress: 2,
			});
			await holds(stand);
			await look(page, info, `guild-tab-${at}`);
			await open(`/guilds/${GUILD}`);
			await stands(page, name, stand);
			await look(page, info, `guild-page-${at}`);

			// Finish it, then a second run: 200 points, of which the cap counts.
			testContract("--finish");
			await open();
			Object.assign(stand, {
				caption: "You finished this run",
				points: 100,
				progress: 5,
			});
			await expect(boardTab(page, "1 to claim")).toBeVisible();
			await holds(stand);
			await claim();
			await open();
			await take();
			testContract("--finish");
			await open();
			await holds({ ...stand, points: CAP });
			await expect(pickOf(page, name).getByText("Cap reached")).toBeVisible();
			await look(page, info, `guild-tab-cap-${at}`);
			await claim();
			await clearRewards(api);
			await context.close();
		});
	}
});

for (const { size, theme } of VIEWS) {
	const at = `${size.width}-${theme}`;
	test(`without a guild the tab shows the way to one, ${at} (#1655)`, async ({
		browser,
	}, info) => {
		test.setTimeout(90_000);
		const { api, context, page } = await openSession(browser, "mod", {
			touch: size.width < 768,
		});
		await page.setViewportSize(size);
		await forceTheme(page, theme);
		await clearRewards(api);
		await page.goto("/contracts/guild");
		await expect(page.getByText("You are not in a guild yet")).toBeVisible();
		await expect(
			page.getByRole("link", { name: "Find a guild" })
		).toHaveAttribute("href", "/guilds/discover");
		await look(page, info, `no-guild-${at}`);
		await page.goto(`/guilds/${GUILD}`);
		await look(page, info, `guild-page-outsider-${at}`);
		await context.close();
	});
}

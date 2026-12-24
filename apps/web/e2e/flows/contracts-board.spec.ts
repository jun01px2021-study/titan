// The Contracts page (#1667): take a contract off the Market, pin it, give it
// up, and claim a finished one, on a desktop and a phone. What was taken stands
// in "Your contracts" over the tabs (#1858) and no longer on its tab; after
// each step that must still be so on another tab and after Back and Forward.
// Then the places: 3 for everyone, 5 with Titan+. On a
// hand-started (workflow_dispatch) run it also attaches shots, as close proof.
import { execFileSync } from "node:child_process";
import { join } from "node:path";

import {
	type Browser,
	expect,
	type Locator,
	type Page,
	type TestInfo,
	test,
} from "@playwright/test";

import { ROLE_USERS, WEB_DIR } from "../env";
import { forceTheme } from "../fixtures";
import { quietNetwork } from "../quiet-network";
import { clearRewards, openSession, runId } from "./helpers";

const SHOTS =
	process.env.GITHUB_EVENT_NAME === "workflow_dispatch" ||
	process.env.E2E_PROOF_SHOTS === "1";

const VIEWS = [
	{ proof: false, size: { height: 900, width: 1440 }, theme: "light" },
	{ proof: true, size: { height: 900, width: 1440 }, theme: "dark" },
	{ proof: true, size: { height: 844, width: 390 }, theme: "light" },
	{ proof: false, size: { height: 844, width: 390 }, theme: "dark" },
] as const;

/** Long enough for a page to answer a press; some requests here never end. */
const SETTLE_MS = 2000;

const MARKET = /\/contracts\/market(\?|$)/u;
const SIDE = /\/contracts\/side(\?|$)/u;
const ELITE = /\/contracts\/elite(\?|$)/u;

/** Another tab brings its own 3D merchant. Without a graphics card (CI) that
 * holds the page for 4 to 5 seconds before the address changes. */
const TAB_CHANGE = { timeout: 20_000 };

/** What a game server does in real life (src/scripts/test-contract.ts). */
function testContract(...args: string[]): void {
	execFileSync("bun", ["src/scripts/test-contract.ts", ...args], {
		cwd: join(WEB_DIR, "..", "server"),
		encoding: "utf8",
		env: { ...process.env, HYPE_TEST_SESSIONS: "true" },
	});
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

/** The server's answer to one press: `take`, `pin`, `drop` or `claim`. */
const answerOf = (page: Page, action: string) =>
	page.waitForResponse(
		(r) =>
			r.request().method() !== "GET" &&
			new RegExp(`/api/progression/hub/contracts/[^/]+/${action}$`, "u").test(
				r.url()
			)
	);

const boardTab = (page: Page, name: string) =>
	page
		.getByRole("navigation", { name: "Contract types" })
		.getByRole("link", { name });

/** The open tab's contracts to take. */
const offerOf = (page: Page, name: string) =>
	page
		.getByRole("list", { exact: true, name: "Contracts" })
		.getByRole("article", { name });

/** What the player holds, over the tabs. */
const yours = (page: Page) =>
	page.getByRole("region", { name: "Your contracts" });

const heldOf = (page: Page, name: string) =>
	yours(page).getByRole("article", { name });

/** Taken and running: over the tabs, and not on offer any more. */
async function runs(page: Page, name: string) {
	const held = heldOf(page, name);
	await expect(held).toHaveCount(1);
	await expect(held.getByRole("button", { name: "Giving up?" })).toBeVisible();
	await expect(offerOf(page, name)).toHaveCount(0);
}

/** Neither taken nor on offer. */
async function gone(page: Page, name: string) {
	await expect(heldOf(page, name)).toHaveCount(0);
	await expect(offerOf(page, name)).toHaveCount(0);
}

/** `here` on the Market and `there` on Side Hustle, also by Back and Forward. */
async function backAndForward(
	page: Page,
	press: (target: Locator) => Promise<void>,
	here: () => Promise<void>,
	there: () => Promise<void>
) {
	await here();
	await press(boardTab(page, "Side Hustle"));
	await expect(page).toHaveURL(SIDE, TAB_CHANGE);
	await there();
	await page.goBack();
	await expect(page).toHaveURL(MARKET, TAB_CHANGE);
	await here();
	await page.goForward();
	await expect(page).toHaveURL(SIDE, TAB_CHANGE);
	await there();
	await page.goBack();
	await expect(page).toHaveURL(MARKET, TAB_CHANGE);
	await here();
}

/** Takes `name` off the open tab, through its question. */
async function take(
	page: Page,
	press: (target: Locator) => Promise<void>,
	name: string,
	button: string
) {
	await press(offerOf(page, name).getByRole("button", { name: button }));
	const question = page
		.getByRole("alertdialog")
		.filter({ hasText: `Take ${name}?` });
	const taken = answerOf(page, "take");
	await press(question.getByRole("button", { name: button }));
	expect((await taken).status()).toBe(200);
	await expect(question).toBeHidden();
	await runs(page, name);
}

/** Gives `name` up: held down, not pressed, because it can't be undone. */
async function giveUp(
	page: Page,
	press: (target: Locator) => Promise<void>,
	name: string,
	shot: () => Promise<void>
) {
	await press(heldOf(page, name).getByRole("button", { name: "Giving up?" }));
	const question = page
		.getByRole("alertdialog")
		.filter({ hasText: `Drop ${name}?` });
	const hold = question.getByRole("button", { name: "Hold to drop contract" });
	await expect(hold).toBeVisible();
	await shot();
	const dropped = answerOf(page, "drop");
	await hold.focus();
	await page.keyboard.down("Space");
	expect((await dropped).status()).toBe(200);
	await page.keyboard.up("Space");
	await expect(question).toBeHidden();
}

// One player, so one view after the other. A run for proof has all four.
test.describe("the board", () => {
	test.describe.configure({ mode: "serial" });
	for (const { size, theme } of VIEWS.filter((v) => SHOTS || !v.proof)) {
		const at = `${size.width}-${theme}`;
		test(`contracts are taken, pinned, given up and claimed, ${at} (#1667)`, async ({
			browser,
		}, info) => {
			test.setTimeout(SHOTS ? 420_000 : 240_000);
			const { user } = ROLE_USERS;
			const touch = size.width < 768;
			const id = `${runId()} ${at}`;
			const [first, second] = [`Give up ${id}`, `Finish ${id}`];
			const { api, context, page } = await openSession(browser, "user", {
				touch,
			});
			const press = (target: Locator) =>
				touch ? target.tap() : target.click();
			const open = async () => {
				await clearRewards(api);
				await page.goto("/contracts/market");
				await quietNetwork(page, SETTLE_MS);
			};
			await page.setViewportSize(size);
			await forceTheme(page, theme);

			// Nothing taken, then take one: it moves from the Market over the tabs.
			testContract("--user", user, "--name", first);
			await open();
			await expect(offerOf(page, first)).toBeVisible();
			await expect(yours(page)).toHaveCount(0);
			await look(page, info, `1-nothing-taken-${at}`);
			await take(page, press, first, "Take contract");
			const running = heldOf(page, first);
			const still = () => runs(page, first);
			await backAndForward(page, press, still, still);
			await look(page, info, `2-active-${at}`);

			// Pin: the other way round, and back. A new contract may start pinned.
			const pin = running.getByRole("button", {
				name: new RegExp(`^(Track|Untrack) ${first}$`, "u"),
			});
			const before = await pin.getAttribute("aria-pressed");
			const after = before === "true" ? "false" : "true";
			for (const pressed of [after, String(before)]) {
				const pinned = answerOf(page, "pin");
				await press(pin);
				expect((await pinned).status()).toBe(200);
				const kept = () => expect(pin).toHaveAttribute("aria-pressed", pressed);
				await backAndForward(page, press, kept, kept);
				await open();
				await expect(pin).toHaveAttribute("aria-pressed", pressed);
			}

			// Give up: gone from the list, and it does not come back.
			await giveUp(page, press, first, () =>
				look(page, info, `3-giving-up-${at}`)
			);
			const left = () => gone(page, first);
			await backAndForward(page, press, left, left);

			// Claim: finished on a game server, paid once, then under Completed.
			testContract("--user", user, "--name", second);
			await open();
			await take(page, press, second, "Take contract");
			testContract("--user", user, "--finish");
			await open();
			const ready = heldOf(page, second);
			const counted = boardTab(page, "1 to claim");
			const waits = async () => {
				await expect(
					ready.getByRole("button", { name: "Claim Reward" })
				).toBeVisible();
				await expect(counted).toBeVisible();
			};
			await backAndForward(page, press, waits, waits);
			await look(page, info, `4-ready-to-claim-${at}`);
			const claimed = answerOf(page, "claim");
			await press(ready.getByRole("button", { name: "Claim Reward" }));
			expect((await claimed).status()).toBe(200);
			await expect(page.getByText(`${second} claimed`).first()).toBeVisible();
			const paid = async () => {
				await expect(ready).toHaveCount(0);
				await expect(counted).toHaveCount(0);
			};
			await backAndForward(page, press, paid, paid);
			await expect(
				page
					.getByRole("region", { name: "Completed" })
					.getByRole("article", { name: second })
			).toBeVisible();
			await look(page, info, `5-claimed-${at}`);
			await press(boardTab(page, "Elite"));
			await expect(page).toHaveURL(ELITE, TAB_CHANGE);
			await look(page, info, `6-elite-${at}`);
			await context.close();
		});
	}

	test("a player holds 3 contracts, and a finished one frees its place (#1858)", async ({
		browser,
	}, info) => {
		await fillPlaces(browser, info, {
			places: 3,
			plusLink: true,
			role: "user",
		});
	});
});

const DESKTOP = { height: 900, width: 1440 };

/** Pictures of the open page on a desktop, a tablet and a phone. */
async function lookEverywhere(page: Page, info: TestInfo, what: string) {
	if (!SHOTS) {
		return;
	}
	const sizes = [
		DESKTOP,
		{ height: 1180, width: 820 },
		{ height: 844, width: 390 },
	];
	for (const theme of ["dark", "light"] as const) {
		await forceTheme(page, theme);
		for (const size of sizes) {
			await page.setViewportSize(size);
			await page.reload();
			await look(page, info, `${what}-${size.width}-${theme}`);
		}
	}
	await page.setViewportSize(DESKTOP);
}

/** Takes contracts until every place is full, then finishes the first. */
async function fillPlaces(
	browser: Browser,
	info: TestInfo,
	{
		places,
		plusLink,
		role,
	}: { places: number; plusLink: boolean; role: "mod" | "user" }
) {
	test.setTimeout(SHOTS ? 900_000 : 240_000);
	await setPlaces(browser);
	const user = ROLE_USERS[role];
	const id = runId();
	const names = Array.from(
		{ length: places },
		(_, i) => `Place ${i + 1} ${id}`
	);
	const extra = `One more ${id}`;
	const { api, context, page } = await openSession(browser, role);
	const press = (target: Locator) => target.click();
	const count = (n: number) =>
		expect(
			yours(page).getByText(`${n} of ${places} places taken`)
		).toBeVisible();
	await page.setViewportSize(DESKTOP);
	await forceTheme(page, "light");
	testContract("--user", user, "--clear");
	for (const name of [...names, extra]) {
		testContract("--user", user, "--name", name, "--keep");
	}
	await clearRewards(api);
	await page.goto("/contracts/market");
	await quietNetwork(page, SETTLE_MS);
	await expect(yours(page)).toHaveCount(0);
	await lookEverywhere(page, info, `places-${places}-with-0`);

	for (const [i, name] of names.entries()) {
		await take(page, press, name, "Take contract");
		await count(i + 1);
		if (i === 0) {
			await expect(
				yours(page).getByRole("link", { name: "5 with Titan+" })
			).toHaveCount(plusLink ? 1 : 0);
			await lookEverywhere(page, info, `places-${places}-with-1`);
		}
	}

	// Full: the offer says so instead of its button.
	const more = offerOf(page, extra);
	const button = more.getByRole("button", { name: "Take contract" });
	await expect(
		more.getByText(`All ${places} of your contract places are taken.`)
	).toBeVisible();
	await expect(button).toHaveCount(0);
	await lookEverywhere(page, info, `places-${places}-full`);

	// One is finished on a game server: first in the row, and its place is free.
	const [done = ""] = names;
	testContract("--user", user, "--finish", "--name", done);
	await page.reload();
	await quietNetwork(page, SETTLE_MS);
	await count(places - 1);
	const first = yours(page).getByRole("article").first();
	await expect(first).toHaveAccessibleName(done);
	await expect(
		first.getByRole("button", { name: "Claim Reward" })
	).toBeVisible();
	await expect(button).toBeVisible();
	await lookEverywhere(page, info, `places-${places}-one-ready`);

	// The free place takes one more; the claim leaves the others alone.
	await take(page, press, extra, "Take contract");
	await count(places);
	const claimed = answerOf(page, "claim");
	await press(heldOf(page, done).getByRole("button", { name: "Claim Reward" }));
	expect((await claimed).status()).toBe(200);
	await expect(heldOf(page, done)).toHaveCount(0);
	for (const name of [...names.slice(1), extra]) {
		await runs(page, name);
	}
	await count(places);
	testContract("--user", user, "--clear");
	await context.close();
}

/** 3 places, 5 with Titan+: what the site gets once every server is ready. */
async function setPlaces(browser: Browser) {
	const { api, context } = await openSession(browser, "admin");
	await expect(async () => {
		const saved = await api.send(
			"PUT",
			"/api/progression/admin/contracts/config",
			{ places: 3, placesPlus: 5, reason: "Browser test of #1858" }
		);
		expect(saved.status).toBe(200);
	}).toPass({ timeout: 20_000 });
	await context.close();
}

// Both play as the same moderator, so one after the other.
test.describe("the moderator", () => {
	test.describe.configure({ mode: "serial" });

	test("Titan+ holds 5 contracts (#1858)", async ({ browser }, info) => {
		await fillPlaces(browser, info, {
			places: 5,
			plusLink: false,
			role: "mod",
		});
	});

	test("a side contract is taken from Side Hustle and dropped (#1667)", async ({
		browser,
	}, info) => {
		test.setTimeout(120_000);
		const name = `Side ${runId()}`;
		testContract("--user", ROLE_USERS.mod, "--name", name, "--kind", "side");
		const { api, context, page } = await openSession(browser, "mod", {
			touch: true,
		});
		const press = (target: Locator) => target.tap();
		await page.setViewportSize({ height: 844, width: 390 });
		await forceTheme(page, "light");
		await clearRewards(api);
		await page.goto("/contracts/side");
		await quietNetwork(page, SETTLE_MS);
		await look(page, info, "7-side-hustle-390");
		await take(page, press, name, "Take side contract");
		await press(boardTab(page, "Market"));
		await expect(page).toHaveURL(MARKET, TAB_CHANGE);
		await runs(page, name);
		await page.goBack();
		await expect(page).toHaveURL(SIDE, TAB_CHANGE);
		await runs(page, name);
		await giveUp(page, press, name, () => Promise.resolve());
		await gone(page, name);
		await context.close();
	});
});

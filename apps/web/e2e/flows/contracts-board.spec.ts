// The Contracts page (#1667): take a contract off the Market, pin it, give it
// up, and claim a finished one, on a desktop and a phone. What was taken is the
// first card of its own tab and on no other; after each step that must still
// be so on another tab and after Back and Forward. On a
// hand-started (workflow_dispatch) run it also attaches shots, as close proof.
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

/** The open tab's contracts: the ones the player holds, then the offers. */
const listed = (page: Page) =>
	page.getByRole("list", { exact: true, name: "Contracts" });

const cardOf = (page: Page, name: string) =>
	listed(page).getByRole("article", { name });

/** The taken contract stands first, still running. */
async function runsFirst(page: Page, name: string) {
	const first = listed(page).getByRole("article").first();
	await expect(first).toHaveAccessibleName(new RegExp(name, "u"));
	await expect(first.getByRole("button", { name: "Giving up?" })).toBeVisible();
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
	await press(cardOf(page, name).getByRole("button", { name: button }));
	const question = page
		.getByRole("alertdialog")
		.filter({ hasText: `Take ${name}?` });
	const taken = answerOf(page, "take");
	await press(question.getByRole("button", { name: button }));
	expect((await taken).status()).toBe(200);
	await expect(question).toBeHidden();
	await expect(cardOf(page, name)).toHaveCount(1);
	await runsFirst(page, name);
}

/** Gives `name` up: held down, not pressed, because it can't be undone. */
async function giveUp(
	page: Page,
	press: (target: Locator) => Promise<void>,
	name: string,
	shot: () => Promise<void>
) {
	await press(page.getByRole("button", { name: "Giving up?" }));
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

			// Nothing taken, then take one: it becomes the first card of the Market.
			testContract("--user", user, "--name", first);
			await open();
			await expect(cardOf(page, first)).toBeVisible();
			await look(page, info, `1-nothing-taken-${at}`);
			await take(page, press, first, "Take contract");
			const running = cardOf(page, first);
			const notHere = () => expect(running).toHaveCount(0);
			await backAndForward(page, press, () => runsFirst(page, first), notHere);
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
				await backAndForward(
					page,
					press,
					() => expect(pin).toHaveAttribute("aria-pressed", pressed),
					notHere
				);
				await open();
				await expect(pin).toHaveAttribute("aria-pressed", pressed);
			}

			// Give up: gone from the list, and it does not come back.
			await giveUp(page, press, first, () =>
				look(page, info, `3-giving-up-${at}`)
			);
			await backAndForward(page, press, notHere, notHere);

			// Claim: finished on a game server, paid once, then under Completed.
			testContract("--user", user, "--name", second);
			await open();
			await take(page, press, second, "Take contract");
			testContract("--user", user, "--finish");
			await open();
			const ready = cardOf(page, second);
			const counted = boardTab(page, "1 to claim");
			await backAndForward(
				page,
				press,
				async () => {
					await expect(
						ready.getByRole("button", { name: "Claim Reward" })
					).toBeVisible();
					await expect(counted).toBeVisible();
				},
				async () => {
					await expect(ready).toHaveCount(0);
					await expect(counted).toBeVisible();
				}
			);
			await look(page, info, `4-ready-to-claim-${at}`);
			const claimed = answerOf(page, "claim");
			await press(page.getByRole("button", { name: "Claim Reward" }));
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
	await expect(cardOf(page, name)).toHaveCount(0);
	await page.goBack();
	await expect(page).toHaveURL(SIDE, TAB_CHANGE);
	await runsFirst(page, name);
	await giveUp(page, press, name, () => Promise.resolve());
	await expect(cardOf(page, name)).toHaveCount(0);
	await context.close();
});

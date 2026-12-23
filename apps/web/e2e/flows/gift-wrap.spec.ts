// Gift Wrap (#1351, #1778), at desktop 1440 and phone 390: one player wraps an
// item, the window stays open on the present, and sends it in a trade, the other accepts it, sees a present and
// not what is inside, unwraps it, and the item says who gave it. On a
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
import { clearRewards, me, openSession } from "./helpers";

const SHOTS =
	process.env.GITHUB_EVENT_NAME === "workflow_dispatch" ||
	process.env.E2E_PROOF_SHOTS === "1";

const VIEWS = [
	{ size: { height: 900, width: 1440 }, theme: "light" },
	{ size: { height: 900, width: 1440 }, theme: "dark" },
	{ size: { height: 844, width: 390 }, theme: "light" },
	{ size: { height: 844, width: 390 }, theme: "dark" },
] as const;

const PRESENT = "A Carefully Wrapped Gift";
/** The inventory, newest first. */
const NEWEST = "/inventory/me?sort=3";

/** Gives the demo user a Gift Wrap and an item (test-gift-wrap.ts). */
function giveItem(): { inventoryId: string; name: string } {
	const out = execFileSync(
		"bun",
		["src/scripts/test-gift-wrap.ts", "--user", ROLE_USERS.user],
		{
			cwd: join(WEB_DIR, "..", "server"),
			encoding: "utf8",
			env: { ...process.env, HYPE_TEST_SESSIONS: "true" },
		}
	);
	return JSON.parse(out.trim().split("\n").at(-1) ?? "");
}

async function look(page: Page, info: TestInfo, what: string) {
	if (!SHOTS) {
		return;
	}
	await page
		.waitForLoadState("networkidle", { timeout: 5000 })
		.catch(() => undefined);
	await info.attach(`1351-${what}.png`, {
		body: await page.screenshot(),
		contentType: "image/png",
	});
}

const tileOf = (page: Page, name: string) =>
	page.locator("main button", { has: page.getByRole("img", { name }) }).first();

const answerOf = (page: Page, path: string) =>
	page.waitForResponse(
		(r) => r.url().endsWith(path) && r.request().method() === "POST"
	);

// The four share two players: one after the other.
test.describe.configure({ mode: "default" });

for (const { size, theme } of VIEWS) {
	const at = `${size.width}-${theme}`;
	test(`a wrapped item goes to another player, who unwraps it (#1351, ${at})`, async ({
		browser,
	}, info) => {
		test.setTimeout(120_000);
		const { inventoryId, name } = giveItem();
		const touch = size.width < 768;
		const giver = await openSession(browser, "user", { touch });
		const friend = await openSession(browser, "user2", { touch });
		const press = (target: Locator) => (touch ? target.tap() : target.click());
		for (const { api, page } of [giver, friend]) {
			await page.setViewportSize(size);
			await forceTheme(page, theme);
			await clearRewards(api);
		}

		// Wrap it: held, not pressed, because it spends the Gift Wrap.
		const { page } = giver;
		await page.goto(NEWEST);
		await press(tileOf(page, name));
		const inspect = page.getByRole("dialog").filter({ hasText: name });
		const hold = inspect.getByRole("button", {
			name: "Hold to wrap as a present",
		});
		await expect(hold).toBeVisible();
		await look(page, info, `1-wrap-${at}`);
		const wrapped = answerOf(page, `/items/${inventoryId}/wrap`);
		await hold.focus();
		await page.keyboard.down("Space");
		expect((await wrapped).status()).toBe(200);
		await page.keyboard.up("Space");

		// The window stays, on the present and what is inside; also after a reload.
		const title = inspect.getByRole("heading", { name: PRESENT });
		await expect(title).toBeVisible();
		await expect(hold).toBeHidden();
		await look(page, info, `2-just-wrapped-${at}`);
		await page.reload();
		await press(tileOf(page, name));
		await expect(title).toBeVisible();
		await expect(inspect.getByText("You wrapped this.")).toBeVisible();
		await look(page, info, `2-reloaded-${at}`);
		await press(inspect.getByRole("button", { name: "Send in a trade" }));
		const { body: to } = await friend.api.get<{
			partner: string;
			secret: string;
		}>("/api/market/trades/url");
		await page
			.getByLabel("Their trade URL")
			.fill(
				`https://titan.tf/trading/new?partner=${to.partner}&secret=${to.secret}`
			);
		await press(page.getByRole("button", { name: "Continue" }));
		const offered = answerOf(page, "/api/market/trades");
		await press(page.getByRole("button", { name: "Send trade offer" }));
		const offer = await offered;
		expect(offer.status()).toBe(201);
		const { id } = (await offer.json()) as { id: string };

		// The offer and the inventory show a present, not the item.
		const other = friend.page;
		await other.goto("/trading");
		const card = other.locator(`#trade-${id}`);
		await card.scrollIntoViewIfNeeded();
		await expect(card).not.toContainText(name);
		await look(other, info, `3-offer-${at}`);
		await press(card.getByRole("button", { exact: true, name: "Accept" }));
		const accepted = answerOf(other, `/api/market/trades/${id}/accept`);
		await press(
			other
				.getByRole("alertdialog")
				.getByRole("button", { name: "Accept trade" })
		);
		expect((await accepted).status()).toBe(200);
		await clearRewards(friend.api);

		const { user } = await me(giver.api);
		await other.goto(NEWEST);
		await press(tileOf(other, PRESENT));
		const present = other.getByRole("dialog").filter({ hasText: PRESENT });
		await expect(present.getByText(`From ${user.name}`).first()).toBeVisible();
		await expect(present).not.toContainText(name);
		await look(other, info, `4-present-${at}`);

		// Unwrapped, it says who gave it.
		const unwrapped = other.waitForResponse((r) => r.url().endsWith("/unwrap"));
		await press(present.getByRole("button", { name: "Unwrap" }));
		expect((await unwrapped).status()).toBe(200);
		const opened = other.getByRole("dialog").filter({ hasText: name });
		await expect(opened).toContainText(`Gifted by ${user.name}`);
		await look(other, info, `5-unwrapped-${at}`);
		await other.goto(NEWEST);
		await press(tileOf(other, name));
		await expect(opened).toContainText(`Gifted by ${user.name}`);

		await giver.context.close();
		await friend.context.close();
	});
}

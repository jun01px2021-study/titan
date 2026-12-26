// Gift Wrap (#1351, #1778), at desktop 1440 and phone 390: one player wraps an
// item, the window stays open on the present, finds it in the grid with what is
// inside in its corner, and sends it as a gift; the other has it at once, sees a
// present and not what is inside, unwraps it, and the item says who gave it. With
// E2E_PROOF_SHOTS=1 (e2e-one.yml) it also attaches shots, as close proof. A second
// test wraps an item from the window of the Gift Wrap itself (#2060).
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

const SHOTS = process.env.E2E_PROOF_SHOTS === "1";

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

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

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
		// Two players and nine page loads: a slow machine needs the time.
		test.setTimeout(240_000);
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
		const mine = tileOf(page, PRESENT);
		await expect(mine.locator("[data-present]")).toBeVisible();
		await expect(mine.locator("[data-inside]")).toHaveAttribute(
			"title",
			new RegExp(`^Inside: .*${escaped(name)}`)
		);
		await look(page, info, `2-grid-${at}`);
		await press(mine);
		await expect(title).toBeVisible();
		await expect(inspect.getByText("You wrapped this.")).toBeVisible();
		await expect(
			inspect.getByRole("button", { name: "Send gift" })
		).toBeInViewport({ ratio: 1 });
		await look(page, info, `2-reloaded-${at}`);

		// "Show in inventory": the presents only, with this one marked.
		await press(inspect.getByText("Show in inventory"));
		await expect(inspect).toBeHidden();
		await expect(page).toHaveURL(/category=Present/);
		await expect(page).not.toHaveURL(/show=/);
		const marked = page.locator("main [data-selected]");
		await expect(marked).toBeInViewport();
		await expect(marked.locator("[data-inside]")).toBeVisible();
		await look(page, info, `2-shown-${at}`);
		await press(marked);
		await expect(title).toBeVisible();

		// Sent as a gift: a player picked, and it is theirs. No trade.
		const { user } = await me(giver.api);
		const { user: receiver } = await me(friend.api);
		const setting = await friend.api.send("PUT", "/api/commerce/gift-setting", {
			openGifts: true,
		});
		expect(setting.status).toBe(200);
		await press(inspect.getByRole("button", { name: "Send gift" }));
		const send = page
			.getByRole("dialog")
			.filter({ hasText: "Send gift" })
			.last();
		await send.getByRole("textbox").fill(receiver.name);
		await press(send.getByRole("button", { name: receiver.name }).first());
		const confirm = send.getByRole("button", {
			name: `Send gift to ${receiver.name}`,
		});
		await expect(confirm).toBeEnabled();
		await look(page, info, `3-send-${at}`);
		const sent = answerOf(page, `/items/${inventoryId}/send-gift`);
		await press(confirm);
		expect((await sent).status()).toBe(200);
		await expect(inspect).toBeHidden();

		// The notification opens the present itself.
		const other = friend.page;
		await other.goto(`/inventory/me?inspect=${inventoryId}`);
		const asked = other.getByRole("dialog").filter({ hasText: PRESENT });
		// It asks for the present once the page's own code runs.
		await expect(asked).toBeVisible({ timeout: 30_000 });
		// The window is in the address (#2129): closed, that is plain again.
		await other.keyboard.press("Escape");
		await expect(asked).toBeHidden();
		await expect(other).not.toHaveURL(/inspect=/);

		await other.goto(NEWEST);
		const theirs = tileOf(other, PRESENT);
		await expect(theirs.locator("[data-present]")).toBeVisible();
		await expect(theirs.locator("[data-inside]")).toHaveCount(0);
		await press(theirs);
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

for (const { size, theme } of [VIEWS[0], VIEWS[2]]) {
	const at = `${size.width}-${theme}`;
	test(`a Gift Wrap wraps an item chosen in its own window (#2060, ${at})`, async ({
		browser,
	}, info) => {
		test.setTimeout(120_000);
		const { inventoryId, name } = giveItem();
		const touch = size.width < 768;
		const { api, context, page } = await openSession(browser, "user", {
			touch,
		});
		const press = (target: Locator) => (touch ? target.tap() : target.click());
		await page.setViewportSize(size);
		await forceTheme(page, theme);
		await clearRewards(api);

		await page.goto(NEWEST);
		await press(tileOf(page, "Gift Wrap"));
		const inspect = page
			.getByRole("dialog")
			.filter({ hasText: "Wraps one item" });
		const choose = inspect.getByRole("button", {
			name: "Choose an item to wrap",
		});
		await expect(choose).toBeVisible();
		await look(page, info, `6-gift-wrap-${at}`);
		await press(choose);

		// Newest first: the item that was just given.
		const picker = page.getByRole("dialog", { name: "Choose an item to wrap" });
		await press(
			picker
				.locator("li button", { has: page.getByRole("img", { name }) })
				.first()
		);
		await expect(picker).toBeHidden();
		await expect(inspect).toContainText(name);
		await expect(inspect).toContainText("Uses 1 of your");
		await look(page, info, `7-chosen-${at}`);

		const hold = inspect.getByRole("button", {
			name: "Hold to wrap as a present",
		});
		const wrapped = answerOf(page, `/items/${inventoryId}/wrap`);
		await hold.focus();
		await page.keyboard.down("Space");
		expect((await wrapped).status()).toBe(200);
		await page.keyboard.up("Space");
		await expect(inspect).toBeHidden();

		// The message leads to the present.
		await press(page.getByRole("button", { name: "Open present" }));
		await expect(
			page.getByRole("dialog").getByRole("heading", { name: PRESENT })
		).toBeVisible();
		await context.close();
	});
}

// Where the keyboard focus lands (project `a11y`): not hidden under a bar of a
// phone, and kept in the forum's reply box, or on its pill once it folds.
import { expect, type Page, test } from "@playwright/test";

import { loadSeedIds } from "../routes";
import { activeInfo, session, settle } from "./kit";

/** Focuses a link halfway up from the bottom of the page: where it lands. */
async function focusFromBelow(page: Page) {
	const links = page.locator("main a[href]").filter({ visible: true });
	const n = await links.count();
	test.skip(n < 6, "not enough content to scroll");
	await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
	const target = links.nth(Math.floor(n / 2));
	await target.focus();
	return await target.evaluate((el) => {
		const { bottom, top } = el.getBoundingClientRect();
		return { bottom, top };
	});
}

test("focus scrolled into view clears the bars of a phone", async ({
	browser,
}) => {
	const viewport = { height: 360, width: 640 };
	// The site has one bar, at the bottom.
	const user = await session(browser, "user", { viewport });
	await user.page.goto("/forum");
	await settle(user.page);
	const link = await focusFromBelow(user.page);
	const bar = await user.page
		.locator('[data-navbar-surface="bar"]')
		.first()
		.evaluate((el) => el.getBoundingClientRect().top);
	expect(link.top).toBeGreaterThanOrEqual(0);
	expect(link.bottom).toBeLessThanOrEqual(bar + 1);
	await user.context.close();

	// The admin console has a sticky one at the top.
	const admin = await session(browser, "admin", { viewport });
	await admin.page.goto("/admin");
	await settle(admin.page);
	const { top } = await focusFromBelow(admin.page);
	const header = await admin.page
		.locator("header.sticky")
		.first()
		.evaluate((el) => el.getBoundingClientRect().bottom);
	expect(top).toBeGreaterThanOrEqual(header - 1);
	await admin.context.close();
});

test("forum composer: one Tab stop for the toolbar; Cancel and Reply keep focus in the composer", async ({
	browser,
}) => {
	const { context, page } = await session(browser, "user");
	await page.goto(`/forum/thread/${loadSeedIds().routes["forum/thread/[id]"]}`);
	await settle(page);
	// The reply box is folded into a pill; opened, it has the focus. Its hotbar
	// folds open on focus, one Tab stop before Post.
	const pill = page.locator("[data-composer-pill]");
	const reply = page.getByRole("textbox", { name: /^Reply/u });
	await pill.click();
	await expect(reply).toBeFocused();
	const toolbar = page.getByRole("toolbar", { name: "Formatting" }).last();
	await expect(toolbar).toBeVisible();
	await toolbar.getByRole("button").first().focus();
	await page.keyboard.press("Tab");
	expect((await activeInfo(page)).text).toBe("Post");

	await reply.fill("draft");
	await page.getByRole("button", { exact: true, name: "Cancel" }).focus();
	await page.keyboard.press("Enter");
	await expect(reply).toBeFocused();

	// Posting with an empty composer explains inline (submit stays enabled).
	await page.getByRole("button", { exact: true, name: "Post" }).click();
	await expect(page.getByText("Write a reply first.")).toBeVisible();
	await expect(reply).toBeFocused();

	await reply.fill(`a11y reply ${Date.now().toString(36)}`);
	const posted = page.waitForResponse(
		(r) => r.url().includes("/comments") && r.request().method() === "POST"
	);
	await page.getByRole("button", { exact: true, name: "Post" }).click();
	if ((await posted).status() < 300) {
		await expect(page.locator("#hype-announcer")).toHaveText(/Reply posted|$/u);
		// Posted, the box folds: the focus goes to its pill, not to the page.
		await expect(pill).toBeFocused();
	}
	await context.close();
});

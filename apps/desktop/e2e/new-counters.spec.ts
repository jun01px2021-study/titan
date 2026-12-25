// The sidebar's "new" counters (#1559) count what is new on a titan.tf page of
// their own. Of the launcher's seven rows (#1672) only Chat leads to one, the
// messages (#2034); news waiting elsewhere on the site (`?mock=news`) puts no
// number on any.
import { expect, test } from "@playwright/test";

import { open, watch } from "./helpers";

test("news of pages without a row puts no counter on another row", async ({
	page,
}) => {
	const problems = watch(page);
	await open(page, "home", ["no-auto-update", "signed-in", "news"]);
	const nav = page.getByRole("navigation", { name: "Pages" });
	await expect(
		nav.getByRole("button", { exact: true, name: "Studio" })
	).toBeVisible();
	await page.waitForLoadState("networkidle");
	await expect(nav.locator(".badge-pop")).toHaveCount(0);
	expect(problems).toEqual([]);
});

test("Chat counts the chats with unread messages until they are read", async ({
	page,
}) => {
	const problems = watch(page);
	await open(page, "home", ["no-auto-update", "signed-in", "messages"]);
	const marks = page
		.getByRole("navigation", { name: "Pages" })
		.locator(".badge-pop");
	await expect(marks).toHaveCount(1);
	await expect(marks).toContainText("2");
	await page.goto(
		"/?mock=no-auto-update,signed-in,messages#chat/messages/guild"
	);
	await expect(marks).toContainText("1");
	expect(problems).toEqual([]);
});

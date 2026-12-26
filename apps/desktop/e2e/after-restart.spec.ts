// What the player chose is still chosen after a restart of the launcher: a
// fresh window that has only its own storage.
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { open } from "./helpers";

const MOCKS = ["no-auto-update", "signed-in"];

async function restart(page: Page, hash: string) {
	// Only the part after the # differs else, and that is no new window.
	await page.goto("about:blank");
	await open(page, hash, MOCKS);
}

const shown = (page: Page, name: string) =>
	page
		.getByRole("group", { name: "Show" })
		.getByRole("button", { exact: true, name });

test("the filter of Installations", async ({ page }) => {
	await open(page, "custom", MOCKS);
	await shown(page, "Disabled").click();
	await restart(page, "custom");
	await expect(shown(page, "Disabled")).toHaveAttribute("aria-pressed", "true");
});

test("the tab of the feed", async ({ page }) => {
	const tab = (name: string) =>
		page
			.getByRole("tablist", { name: "Show in the feed" })
			.getByRole("tab", { name });
	await open(page, "feed", MOCKS);
	await tab("Recent").click();
	await expect(tab("Recent")).toHaveAttribute("aria-selected", "true");
	await restart(page, "feed");
	await expect(tab("Recent")).toHaveAttribute("aria-selected", "true");
});

test("the chat channel", async ({ page }) => {
	await open(page, "chat", MOCKS);
	await page
		.getByRole("navigation", { name: "Chat channels" })
		.getByRole("button", { name: /US - MvM x100/u })
		.click();
	const log = page.getByRole("log", { name: "US - MvM x100 messages" });
	await expect(log).toBeVisible();
	await restart(page, "chat");
	await expect(log).toBeVisible();
});

test("what the bell shows", async ({ page }) => {
	const bell = page.getByRole("button", {
		name: /^Notifications, \d+ unread/u,
	});
	await open(page, "home", MOCKS);
	await bell.click();
	await shown(page, "All").click();
	await restart(page, "home");
	await bell.click();
	await expect(shown(page, "All")).toHaveAttribute("aria-pressed", "true");
});

// The launcher's right-click menus (issue #568) against the browser mock.
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { open, watch } from "./helpers";

const menuOf = (page: Page) => page.getByRole("menu");
const rowsOf = (page: Page) => menuOf(page).getByRole("menuitem");
const labelsOf = (page: Page) =>
	menuOf(page).locator(".ctx-menu__label").allTextContents();
const navOf = (page: Page) => page.getByRole("navigation", { name: "Pages" });

test.describe("right-click menus", () => {
	test("the webview's own menu never opens, on any page", async ({ page }) => {
		const problems = watch(page);
		await open(page, "downloads", ["no-auto-update", "signed-in"]);
		await page.evaluate(() => {
			const seen: boolean[] = [];
			Object.assign(window, { seen });
			// Read once every other listener has had the event.
			window.addEventListener(
				"contextmenu",
				(e) => setTimeout(() => seen.push(e.defaultPrevented)),
				true
			);
		});
		for (const target of [
			page.getByRole("heading", { level: 1 }),
			page.locator(".ln-pack").first(),
			navOf(page).getByRole("button").first(),
		]) {
			await target.click({ button: "right" });
			await expect(menuOf(page)).toBeVisible();
			await page.keyboard.press("Escape");
			await expect(menuOf(page)).toHaveCount(0);
		}
		await expect
			.poll(() =>
				page.evaluate(() => (window as unknown as { seen: boolean[] }).seen)
			)
			.toEqual([true, true, true]);
		expect(problems).toEqual([]);
	});

	test("a pack: Verify files, Repair, Open folder and Uninstall, which asks first", async ({
		page,
	}) => {
		await open(page, "downloads", ["no-auto-update"]);
		const pack = page
			.locator(".ln-pack")
			.filter({ has: page.getByRole("button", { name: /: more$/u }) })
			.first();
		await pack.click({ button: "right", position: { x: 120, y: 12 } });
		await expect(menuOf(page)).toBeVisible();
		const labels = await labelsOf(page);
		expect(labels.slice(-4)).toEqual([
			"Verify files",
			"Repair",
			"Open folder",
			"Uninstall",
		]);
		await rowsOf(page).filter({ hasText: "Uninstall" }).click();
		await expect(page.getByRole("alertdialog")).toBeVisible();
		await page.getByRole("button", { name: "Keep" }).click();
		await expect(page.getByRole("alertdialog")).toHaveCount(0);
		// Still installed: its card keeps the "more" button.
		const more = pack.getByRole("button", { name: /: more$/u });
		await expect(more).toBeVisible();
		const name = (await more.getAttribute("aria-label"))?.split(":")[0];

		await pack.click({ button: "right", position: { x: 120, y: 12 } });
		await rowsOf(page).filter({ hasText: "Uninstall" }).click();
		await page
			.getByRole("alertdialog")
			.getByRole("button", { name: "Uninstall" })
			.click();
		await expect(page.getByRole("alertdialog")).toHaveCount(0);
		await expect(
			page.getByRole("button", { exact: true, name: `${name}: install` })
		).toBeVisible();
	});

	test("a menu stays when the page moves by itself and closes when the player scrolls", async ({
		page,
	}) => {
		await open(page, "downloads", ["no-auto-update"]);
		await page.locator(".ln-pack").first().click({ button: "right" });
		await expect(menuOf(page)).toBeVisible();
		const moved = await page.evaluate(async () => {
			const box = [...document.querySelectorAll("*")].find(
				(el) =>
					el.scrollHeight > el.clientHeight + 40 &&
					["auto", "scroll"].includes(getComputedStyle(el).overflowY)
			);
			box?.scrollBy({ behavior: "instant", top: 40 });
			await new Promise((r) => setTimeout(r, 200));
			return box?.scrollTop ?? 0;
		});
		expect(moved).toBeGreaterThan(0);
		await expect(menuOf(page)).toBeVisible();
		await page.mouse.move(700, 500);
		await page.mouse.wheel(0, 60);
		await expect(menuOf(page)).toHaveCount(0);
	});

	test("a chat message: staff get Delete, players don't", async ({ page }) => {
		for (const staff of [false, true]) {
			await open(page, "chat", staff ? ["signed-in", "staff"] : ["signed-in"]);
			await page.reload();
			await page
				.getByRole("button", { name: /Global/u })
				.first()
				.click();
			const line = page
				.getByRole("log", { name: "Global messages" })
				.getByText("upgrade crit resist before the tank");
			await line.click({ button: "right" });
			await expect(menuOf(page)).toBeVisible();
			expect(await labelsOf(page)).toEqual(
				staff
					? ["Copy text", "View profile", "Delete message"]
					: ["Copy text", "View profile"]
			);
			if (staff) {
				await rowsOf(page).filter({ hasText: "Delete message" }).click();
				await expect(line).toHaveCount(0);
			}
		}
	});

	test("a text field: Cut, Copy, Paste and Select all", async ({ page }) => {
		await open(page, "downloads", ["no-auto-update"]);
		const search = page.getByRole("searchbox").or(page.getByRole("textbox"));
		const field = search.first();
		await field.fill("mvm");
		await field.selectText();
		await field.click({ button: "right" });
		await expect(menuOf(page)).toBeVisible();
		const labels = await labelsOf(page);
		expect(labels.slice(0, 4)).toEqual(["Cut", "Copy", "Paste", "Select all"]);
		await rowsOf(page).filter({ hasText: "Cut" }).click();
		await expect(field).toHaveValue("");
		// A letter typed in a field is text, never a row's shortcut.
		await field.pressSequentially("f");
		await expect(field).toHaveValue("f");
	});

	test("the sidebar: Back and Forward follow the pages, by menu and by key", async ({
		page,
	}) => {
		await open(page, "downloads", ["no-auto-update"]);
		const title = page.getByRole("heading", { level: 1 });
		// Signed out, Settings is the gear beside Sign in (#1137).
		await page.getByRole("button", { exact: true, name: "Settings" }).click();
		await expect(title).toHaveText("Settings");
		await title.click({ button: "right" });
		const back = rowsOf(page).filter({ hasText: "Back" });
		const forward = rowsOf(page).filter({ hasText: "Forward" });
		await expect(forward).toHaveAttribute("aria-disabled", "true");
		await back.click();
		await expect(title).toHaveText("Downloads");
		await page.keyboard.press("Alt+ArrowRight");
		await expect(title).toHaveText("Settings");
		await page.keyboard.press("Alt+ArrowLeft");
		await expect(title).toHaveText("Downloads");
	});

	test("opens from the keyboard, moves with the arrows, gives focus back", async ({
		page,
	}) => {
		await open(page, "downloads", ["no-auto-update"]);
		const item = navOf(page).getByRole("button", { name: "Installations" });
		await item.focus();
		await page.keyboard.press("Shift+F10");
		await expect(menuOf(page)).toBeVisible();
		await page.keyboard.press("End");
		await expect(
			menuOf(page).locator(".ctx-menu__item[data-active]")
		).toHaveText("Customise sidebar");
		await page.keyboard.press("Escape");
		await expect(menuOf(page)).toHaveCount(0);
		await expect(item).toBeFocused();
	});

	test("stays inside the window near its corner", async ({ page }) => {
		await open(page, "settings", ["no-auto-update"]);
		await page.mouse.click(895, 595, { button: "right" });
		await expect(menuOf(page)).toBeVisible();
		const box = await menuOf(page).boundingBox();
		expect(box && box.x + box.width).toBeLessThanOrEqual(900);
		expect(box && box.y + box.height).toBeLessThanOrEqual(600);
	});
});

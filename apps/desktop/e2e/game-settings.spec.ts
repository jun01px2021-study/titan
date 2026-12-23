// #844: TF2's settings in the launcher, against the browser mock
// (src/lib/mock-game-settings.ts). PLAY_SHOTS saves screenshots for the issue.
import { expect, type Page, test } from "@playwright/test";

import { open, seriousViolations, watch } from "./helpers";

const shots = process.env.PLAY_SHOTS;
const PAGE = "downloads/game-settings";
const CALM = ["no-auto-update"];

async function shot(page: Page, name: string) {
	if (!shots) {
		return;
	}
	await expect(page.locator("#splash")).toHaveCount(0);
	await page.waitForTimeout(400);
	await page.screenshot({ path: `${shots}/844-${name}.png` });
}

const fits = (page: Page) =>
	page.evaluate(
		() => document.documentElement.scrollWidth <= window.innerWidth
	);

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const toggle = (page: Page, name: string) =>
	page.getByRole("switch", { exact: true, name });
const list = (page: Page, name: string) =>
	page.getByRole("combobox", { exact: true, name });
const undo = (page: Page, label: string) =>
	page.getByRole("button", { name: `${label}: undo` });
const undoAll = (page: Page) =>
	page.getByRole("button", { exact: true, name: "Undo all" });
/** A setting's name, notes and control. */
const row = (page: Page, label: string) =>
	page
		.locator(".dl-panel > div")
		.filter({ has: page.getByText(label, { exact: true }) });

test("from Downloads to the settings and back, found by a setting's name", async ({
	page,
}) => {
	const problems = watch(page);
	await open(page, "downloads", CALM);
	const tools = page.getByRole("region", { name: "TF2 tools" });
	await expect(tools).toContainText("Game settings");
	await tools.scrollIntoViewIfNeeded();
	await shot(page, "downloads");

	const search = page.getByRole("searchbox");
	await search.fill("crosshair");
	await expect(tools).toBeVisible();
	await expect(page.getByText(/Nothing here is called/u)).toHaveCount(0);
	await search.fill("zzz");
	await expect(tools).toHaveCount(0);
	await search.fill("fov");
	await tools.getByRole("button", { name: "Game settings: open" }).click();
	await expect(title(page)).toHaveText("Game settings");
	await expect(page).toHaveURL(/#downloads\/game-settings$/u);

	await page
		.getByRole("main")
		.getByRole("button", { exact: true, name: "Downloads" })
		.click();
	await expect(title(page)).toHaveText("Downloads");
	await expect(search).toHaveValue("fov");
	expect(problems).toEqual([]);
});

test("a change is saved at once and undone with one click", async ({
	page,
}) => {
	const problems = watch(page);
	await open(page, PAGE, CALM);
	await expect(undoAll(page)).toBeDisabled();

	await expect(toggle(page, "Damage numbers")).toBeChecked();
	await toggle(page, "Damage numbers").click();
	await expect(toggle(page, "Damage numbers")).not.toBeChecked();

	await list(page, "Frame limit").click();
	await page.getByRole("option", { name: "144 FPS" }).click();
	await expect(list(page, "Frame limit")).toContainText("144 FPS");

	const fov = page.getByRole("slider", { name: "Field of view (FOV)" });
	await fov.focus();
	await page.keyboard.press("ArrowLeft");
	await page.keyboard.press("ArrowLeft");
	await expect(fov).toHaveValue("88");
	await page.getByRole("slider", { name: "Hit sound volume" }).focus();
	await page.keyboard.press("ArrowLeft");
	await expect(row(page, "Hit sound volume")).toContainText("70%");

	// Still there after leaving the page.
	await page
		.getByRole("main")
		.getByRole("button", { exact: true, name: "Downloads" })
		.click();
	await page.getByRole("button", { name: "Game settings: open" }).click();
	await expect(list(page, "Frame limit")).toContainText("144 FPS");
	await shot(page, "changed");

	await undo(page, "Damage numbers").click();
	await expect(toggle(page, "Damage numbers")).toBeChecked();
	await expect(undo(page, "Damage numbers")).toHaveCount(0);
	// The keyboard stays on the setting.
	await expect(toggle(page, "Damage numbers")).toBeFocused();

	await undoAll(page).click();
	await expect(
		page.getByText("All settings are back to what they were.")
	).toBeVisible();
	await expect(list(page, "Frame limit")).toContainText("400 FPS");
	await expect(fov).toHaveValue("90");
	await expect(undoAll(page)).toBeDisabled();
	expect(problems).toEqual([]);
});

test("the page says what autoexec.cfg sets too", async ({ page }) => {
	await open(page, PAGE, [...CALM, "settings-autoexec"]);
	const note = "Your autoexec.cfg sets this too.";
	await expect(page.getByText(note)).toHaveCount(2);
	await expect(row(page, "Frame limit")).toContainText(note);
	await expect(list(page, "Frame limit")).toContainText("300 FPS");
	const colour = list(page, "Crosshair colour");
	await expect(colour).toContainText("Your own");
	await colour.click();
	await page.getByRole("option", { name: "Green" }).click();
	await expect(colour).toContainText("Green");
	await undo(page, "Crosshair colour").click();
	await expect(colour).toContainText("Your own");
	await shot(page, "autoexec");
});

test("launch options without room, a change that fails, and no TF2", async ({
	page,
}) => {
	await open(page, PAGE, [...CALM, "settings-too-long", "settings-fail"]);
	const alert = page.getByRole("alert");
	await expect(alert).toContainText("Your launch options are too long");
	await shot(page, "too-long");

	await toggle(page, "Left-handed").click();
	await expect(
		page.getByText("The launcher isn't allowed to change that file.")
	).toBeVisible();
	await expect(toggle(page, "Left-handed")).not.toBeChecked();
	await toggle(page, "Left-handed").click();
	await expect(toggle(page, "Left-handed")).toBeChecked();

	await alert.getByRole("button", { name: "Open settings" }).click();
	await expect(title(page)).toHaveText("Settings");

	await open(page, PAGE, [...CALM, "no-tf2"]);
	await expect(page.getByRole("alert")).toContainText("TF2 not found");
	await expect(
		page.getByRole("button", { name: "Choose TF2 folder" })
	).toBeVisible();
	await expect(undoAll(page)).toBeDisabled();
});

for (const theme of ["dark", "light"] as const) {
	for (const [width, height] of [
		[1280, 800],
		[1024, 768],
		[900, 600],
	] as const) {
		test(`${theme} ${width}: the page fits and reads well`, async ({
			page,
		}) => {
			await page.setViewportSize({ height, width });
			await page.addInitScript(
				(value) => localStorage.setItem("theme", value),
				theme
			);
			await open(page, PAGE, [...CALM, "settings-autoexec"]);
			await toggle(page, "Small weapons").click();
			await expect(undo(page, "Small weapons")).toBeVisible();
			expect(await fits(page)).toBe(true);
			await expect.poll(() => seriousViolations(page)).toEqual([]);
			await shot(page, `${theme}-${width}`);
		});
	}
}

// #844: GameBanana's hit sounds and kill sounds in the launcher, against the
// browser mock (src/lib/mock-sounds.ts). PLAY_SHOTS saves screenshots.
import { expect, type Page, test } from "@playwright/test";

import { open, seriousViolations, watch } from "./helpers";

const shots = process.env.PLAY_SHOTS;
const SOUNDS = "downloads/sounds";
const CALM = ["no-auto-update"];
const ARENA = "Arena Ding";
const PACK = "Bell Collection";

async function shot(page: Page, name: string) {
	if (!shots) {
		return;
	}
	await expect(page.locator("#splash")).toHaveCount(0);
	await page.waitForTimeout(400);
	await page.screenshot({ path: `${shots}/844-sounds-${name}.png` });
}

const fits = (page: Page) =>
	page.evaluate(
		() => document.documentElement.scrollWidth <= window.innerWidth
	);

const button = (page: Page, name: string) =>
	page.getByRole("main").getByRole("button", { exact: true, name });
const row = (page: Page, name: string) =>
	page.getByRole("main").getByRole("listitem").filter({ hasText: name });
/** The panel of what TF2 plays when you hit, or when you kill. */
const panel = (page: Page, title: "Hit sound" | "Kill sound") =>
	page
		.getByRole("region", { name: "In use" })
		.locator("section")
		.filter({ has: page.getByRole("heading", { exact: true, name: title }) });

test("both lists: switch, search, order and more; the picks are kept", async ({
	page,
}) => {
	const problems = watch(page);
	await open(page, SOUNDS, CALM);
	await expect(page.getByRole("heading", { level: 1 })).toHaveText(
		"Hit and kill sounds"
	);
	await expect(row(page, ARENA)).toContainText("by earworm");
	expect(await fits(page)).toBe(true);
	await expect(row(page, "")).toHaveCount(24);
	await button(page, "Load more").click();
	await expect(row(page, "")).toHaveCount(26);
	expect(await seriousViolations(page)).toEqual([]);
	await shot(page, "list");

	await button(page, "Kill sounds").click();
	await expect(row(page, "Cash Register")).toBeVisible();
	await expect(row(page, ARENA)).toHaveCount(0);
	await page.getByRole("combobox", { name: "Sort by" }).click();
	await page.getByRole("option", { name: "Newest" }).click();
	const search = page.getByRole("searchbox", { name: "Search sounds" });
	await search.fill("bell");
	await expect(row(page, "")).toHaveCount(1);
	await expect(row(page, "Deep Bell")).toBeVisible();
	await search.fill("zzz");
	await expect(
		page.getByText('GameBanana has no TF2 kill sound called "zzz".')
	).toBeVisible();

	await page.reload();
	await expect(button(page, "Kill sounds")).toHaveAttribute(
		"aria-pressed",
		"true"
	);
	await expect(page.getByRole("combobox", { name: "Sort by" })).toContainText(
		"Newest"
	);
	await button(page, "Downloads").click();
	await expect(page.getByRole("heading", { level: 1 })).toHaveText("Downloads");
	expect(problems).toEqual([]);
});

test("one sound plays at a time, and stops by itself", async ({ page }) => {
	await open(page, SOUNDS, CALM);
	await button(page, `Listen to ${ARENA}`).click();
	await expect(button(page, `Stop ${ARENA}`)).toBeVisible();
	await button(page, "Listen to Soft Click").click();
	await expect(button(page, "Stop Soft Click")).toBeVisible();
	await expect(button(page, `Listen to ${ARENA}`)).toBeVisible();
	await button(page, "Stop Soft Click").click();
	await expect(button(page, "Listen to Soft Click")).toBeVisible();
	await button(page, `Listen to ${ARENA}`).click();
	await expect(button(page, `Listen to ${ARENA}`)).toBeVisible({
		timeout: 10_000,
	});
	await expect(page.getByText("This sound didn't play")).toHaveCount(0);

	const volume = page.getByRole("slider", { name: "Listening volume" });
	await expect(volume).toHaveValue("50");
	await volume.press("ArrowRight");
	await page.reload();
	await expect(volume).toHaveValue("55");
});

test("one click uses a sound, says who else brings one, and one click goes back", async ({
	page,
}) => {
	await open(page, SOUNDS, CALM);
	// Another mod in tf/custom brings both.
	await expect(panel(page, "Hit sound")).toContainText("hitsounds_dir.vpk");
	await button(page, `Use as hit sound: ${ARENA}`).click();
	await expect(
		page.getByRole("progressbar", { name: new RegExp(ARENA, "u") })
	).toBeVisible();
	await expect(page.getByText(`${ARENA} is your hit sound now.`)).toBeVisible();
	const hit = panel(page, "Hit sound");
	await expect(hit).toContainText(ARENA);
	await expect(hit).toContainText("by earworm");
	await expect(hit).toContainText(
		"hitsounds_dir.vpk has a hit sound too. Yours wins"
	);
	await expect(
		hit.getByRole("button", { name: `${ARENA}: open on GameBanana` })
	).toBeVisible();
	await hit.getByRole("button", { name: "Listen to your hit sound" }).click();
	await expect(
		hit.getByRole("button", { name: "Stop your hit sound" })
	).toBeVisible();
	await expect(row(page, ARENA)).toContainText("Hit sound");
	// The same sound may be both.
	await button(page, `Use as kill sound: ${ARENA}`).click();
	await expect(
		page.getByText(`${ARENA} is your kill sound now.`)
	).toBeVisible();
	expect(await fits(page)).toBe(true);
	expect(await seriousViolations(page)).toEqual([]);
	await shot(page, "in-use");

	await button(page, "Remove your hit sound").click();
	await expect(
		page.getByText("TF2 now plays the one of hitsounds_dir.vpk.")
	).toBeVisible();
	await expect(button(page, `Use as hit sound: ${ARENA}`)).toBeVisible();
	await expect(panel(page, "Kill sound")).toContainText(ARENA);
});

test("a folder that TF2 reads first wins, and the page says so", async ({
	page,
}) => {
	await open(page, SOUNDS, [...CALM, "sounds-lose"]);
	await button(page, `Use as hit sound: ${ARENA}`).click();
	await expect(panel(page, "Hit sound")).toContainText(
		`!loud-sounds wins over ${ARENA}`
	);
	await panel(page, "Hit sound")
		.getByRole("button", { name: "Hit sound: open Installations" })
		.click();
	await expect(page).toHaveURL(/#custom$/u);
});

test("a download with several sounds asks which one, after listening", async ({
	page,
}) => {
	await open(page, SOUNDS, CALM);
	await button(page, `Use as hit sound: ${PACK}`).click();
	const question = page.getByRole("alertdialog");
	await expect(question).toContainText(`${PACK} comes with 4 sounds.`);
	await expect(question).toContainText("1 more sound in this download");
	await expect(
		question.getByRole("radio", { name: /^hitsound\.wav/u })
	).toBeChecked();
	await question
		.getByRole("button", { name: "Listen to bell_low.wav" })
		.click();
	await expect(
		question.getByRole("button", { name: "Stop bell_low.wav" })
	).toBeVisible();
	// Polled: the window is see-through while it fades in.
	await expect
		.poll(() => seriousViolations(page, "[role=alertdialog]"))
		.toEqual([]);
	await shot(page, "pick");
	await question.getByRole("button", { name: "Cancel" }).click();
	await expect(question).toHaveCount(0);
	await expect(panel(page, "Hit sound")).toContainText("hitsounds_dir.vpk");

	await button(page, `Use as hit sound: ${PACK}`).click();
	await question.getByRole("radio", { name: /^bell_low\.wav/u }).check();
	await question.getByRole("button", { name: "Use as hit sound" }).click();
	await expect(page.getByText(`${PACK} is your hit sound now.`)).toBeVisible();
	await expect(panel(page, "Hit sound")).toContainText(PACK);
});

test("a sound TF2 can't play says why, and a download can be cancelled", async ({
	page,
}) => {
	await open(page, SOUNDS, CALM);
	await button(page, "Use as hit sound: Vinyl Crackle").click();
	await expect(
		page.getByText("This download holds only MP3 or OGG files.")
	).toBeVisible();
	await button(page, `Use as hit sound: ${ARENA}`).click();
	await button(page, `Cancel ${ARENA}`).click();
	await expect(button(page, `Use as hit sound: ${ARENA}`)).toBeVisible();
	await expect(panel(page, "Hit sound")).toContainText("hitsounds_dir.vpk");
});

test("a hit sound that is off in TF2's settings is turned on, and off again", async ({
	page,
}) => {
	await open(page, "downloads/game-settings", CALM);
	const setting = page.getByRole("switch", { exact: true, name: "Hit sound" });
	await setting.click();
	await expect(setting).not.toBeChecked();
	const go = (hash: string) =>
		page.evaluate((next) => {
			window.location.hash = next;
		}, hash);
	await go(SOUNDS);
	await expect(panel(page, "Hit sound")).toContainText(
		"Hit sounds are turned off in TF2's settings."
	);
	await button(page, `Use as hit sound: ${ARENA}`).click();
	await expect(
		page.getByText("It is turned on in TF2's settings too")
	).toBeVisible();
	await expect(panel(page, "Hit sound")).not.toContainText("turned off");
	await button(page, "Remove your hit sound").click();
	await expect(panel(page, "Hit sound")).toContainText(
		"Hit sounds are turned off in TF2's settings."
	);
	await button(page, "Hit sound: Turn on").click();
	await expect(panel(page, "Hit sound")).not.toContainText("turned off");
});

test("while TF2 runs the window waits, then goes on", async ({ page }) => {
	await open(page, SOUNDS, [...CALM, "tf2-running"]);
	await button(page, `Use as hit sound: ${ARENA}`).click();
	const question = page.getByRole("alertdialog");
	await expect(question).toContainText("TF2 is running");
	await expect(
		question.getByRole("button", { name: "Waiting for TF2 to close" })
	).toBeDisabled();
	await page.evaluate(() =>
		(window as unknown as { closeTf2: () => void }).closeTf2()
	);
	await question
		.getByRole("button", { exact: true, name: "Use as hit sound" })
		.click({ timeout: 15_000 });
	await expect(page.getByText(`${ARENA} is your hit sound now.`)).toBeVisible();
});

test("GameBanana is down: one plain message, and Retry brings it back", async ({
	page,
}) => {
	await open(page, SOUNDS, [...CALM, "sounds-down"]);
	const alert = page.getByRole("main").getByRole("alert");
	await expect(alert).toContainText("Sounds didn't load");
	await expect(alert).toContainText("GameBanana can't be reached right now.");
	await shot(page, "down");
	await alert.getByRole("button", { name: "Retry" }).click();
	await expect(row(page, ARENA)).toBeVisible();
});

for (const theme of ["dark", "light"] as const) {
	test(`${theme}: the smallest window fits it and reads well`, async ({
		page,
	}) => {
		await page.setViewportSize({ height: 600, width: 900 });
		await page.addInitScript(
			(value) => localStorage.setItem("theme", value),
			theme
		);
		await open(page, SOUNDS, CALM);
		await expect(row(page, ARENA)).toBeVisible();
		await expect(panel(page, "Kill sound")).toBeVisible();
		expect(await fits(page)).toBe(true);
		expect(await seriousViolations(page)).toEqual([]);
		await shot(page, `list-${theme}`);
	});
}

test("Downloads has the sounds under TF2 tools, and its search finds them", async ({
	page,
}) => {
	await open(page, "downloads", CALM);
	const tools = page.getByRole("region", { name: "TF2 tools" });
	await page.getByRole("searchbox").fill("kill sound");
	await expect(tools).toBeVisible();
	await tools
		.getByRole("button", { name: "Hit and kill sounds: open" })
		.click();
	await expect(page).toHaveURL(/#downloads\/sounds$/u);
	await expect(page.getByRole("heading", { level: 1 })).toHaveText(
		"Hit and kill sounds"
	);
});

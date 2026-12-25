// The sound of a Workshop item has the site's volume slider (#2018): in the
// staff list and on the item's own page the level is the same one, a second
// sound stops the first, and a press on the waveform jumps there.
import { randomUUID } from "node:crypto";

import { encodeWavPcm16, sineWave } from "@hype/contracts/wav";
import { expect, type Locator, type Page, test } from "@playwright/test";

import { BASE_URL } from "../env";
import type { Session } from "../flows/helpers";
import { DESKTOP, PHONE } from "../new-marks/kit";
import { SLOW, write } from "../social-proof/kit";
import { enter, shoot } from "./kit";

const RATE = 44_100;
/** The longest a battle call may be, in seconds. */
const SECONDS = 5;
const HORN = "Battle call: low horn";
const WHISTLE = "Battle call: long whistle";

/** Three swells of one note, so the waveform has a shape to press on. */
function call(hz: number): Buffer {
	const samples = sineWave(SECONDS, RATE, hz, 0.8).map(
		(sample, at) =>
			sample * Math.abs(Math.sin((Math.PI * 3 * at) / (SECONDS * RATE)))
	);
	return Buffer.from(encodeWavPcm16(samples, RATE));
}

/** A player sends a sound as the Item Designer does; the item's id. */
async function send({ api, context }: Session, title: string, hz: number) {
	const res = await context.request.post("/api/workshop/uploads/audio", {
		headers: { "idempotency-key": randomUUID(), origin: BASE_URL },
		multipart: {
			file: { buffer: call(hz), mimeType: "audio/wav", name: "call.wav" },
			kind: "battle-call",
		},
	});
	expect(res.ok(), await res.text()).toBe(true);
	const { id: uploadId } = (await res.json()) as { id: string };
	const { id } = await write<{ id: string }>(
		api,
		"POST",
		"/api/workshop/submissions",
		{
			creator: true,
			description: "Made in the Item Designer.",
			designer: { kind: "battle-call", uploadId },
			itemName: title.split(": ")[1],
			itemRarity: "Rare",
			tags: ["Item Designer"],
			title,
			type: "Item",
		}
	);
	return id;
}

const press = (where: Locator, name: "Play" | "Stop") =>
	where.getByRole("button", { exact: true, name });
const volume = (where: Locator) =>
	where.getByRole("slider", { name: "Sound preview volume" });
const waveform = (where: Locator) =>
	where.getByRole("slider", { name: "Position in the sound" });

/** On a phone the slider is on the button's row, inside the screen. */
async function expectBeside(page: Page, where: Locator): Promise<void> {
	await page.setViewportSize(PHONE);
	await expect(async () => {
		const button = await press(where, "Play").boundingBox();
		const slider = await where.locator(".item-sound-volume").boundingBox();
		if (!(button && slider)) {
			throw new Error("no player on the page");
		}
		const middle = (box: { height: number; y: number }) =>
			box.y + box.height / 2;
		expect(Math.abs(middle(button) - middle(slider))).toBeLessThan(12);
		expect(slider.x).toBeGreaterThan(button.x + button.width);
		expect(slider.x + slider.width).toBeLessThanOrEqual(PHONE.width);
	}).toPass({ timeout: 15_000 });
	await page.setViewportSize(DESKTOP);
}

test("a Workshop sound has the volume slider in the list and on its page", async ({
	browser,
}) => {
	test.setTimeout(420_000);
	const player = await enter(browser, "user2");
	const id = await send(player, HORN, 220);
	await send(player, WHISTLE, 880);
	await player.context.close();

	const { context, page } = await enter(browser, "mod");
	const main = page.getByRole("main").first();
	const cardOf = (title: string) =>
		main
			.getByRole("listitem")
			.filter({ has: page.getByRole("heading", { exact: true, name: title }) });
	const horn = cardOf(HORN);
	const whistle = cardOf(WHISTLE);

	await test.step("one level for every sound in the list", async () => {
		await page.goto("/admin/workshop-reviews");
		await horn.scrollIntoViewIfNeeded(SLOW);
		await expect(press(horn, "Play")).toBeVisible(SLOW);
		await whistle.scrollIntoViewIfNeeded(SLOW);
		await expect(press(whistle, "Play")).toBeVisible(SLOW);
		await volume(horn).focus();
		await page.keyboard.press("Home");
		for (let step = 0; step < 8; step += 1) {
			await page.keyboard.press("ArrowRight");
		}
		await expect(volume(horn)).toHaveValue("40");
		await expect(volume(whistle)).toHaveValue("40");
	});

	await test.step("a second sound stops the first", async () => {
		await press(horn, "Play").click();
		await expect(press(horn, "Stop")).toBeVisible();
		await press(whistle, "Play").click();
		await expect(press(whistle, "Stop")).toBeVisible();
		await expect(press(horn, "Play")).toBeVisible();
		await press(whistle, "Stop").click();
		await expect(press(whistle, "Play")).toBeVisible();
	});

	await test.step("pictures of the list", async () => {
		await expectBeside(page, horn);
		await shoot(page, "2018-admin-list", volume(horn));
	});

	await test.step("the item's page has the same level, and jumps", async () => {
		await page.goto(`/workshop/${id}`);
		await expect(press(main, "Play")).toBeVisible(SLOW);
		await expect(volume(main)).toHaveValue("40");
		const box = await waveform(main).boundingBox();
		await waveform(main).click({
			position: { x: (box?.width ?? 0) * 0.6, y: 40 },
		});
		await expect(press(main, "Stop")).toBeVisible();
		await expect
			.poll(async () =>
				Number(await waveform(main).getAttribute("aria-valuenow"))
			)
			.toBeGreaterThanOrEqual(SECONDS * 0.55);
		await press(main, "Stop").click();
		await expectBeside(page, main);
		await shoot(page, "2018-workshop-page", volume(main));
	});
	await context.close();
});

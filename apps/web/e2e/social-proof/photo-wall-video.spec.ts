// A player's video on the photo wall (#1141) on a desktop and a phone: a
// player picks an mp4, stops it halfway and goes on, staff watch it in their
// queue and accept it, and another player finds its still on the wall and
// plays it.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, type Locator, type Page, test } from "@playwright/test";

import { type SessionRole, WEB_DIR } from "../env";
import { type Api, me, runId } from "../flows/helpers";
import {
	expectPlace,
	onlyLocal,
	openScreen,
	pressToOpen,
	type Screen,
	SLOW,
	WIDTHS,
	type Width,
} from "./kit";
import {
	MEDIA,
	type PictureStore,
	showStored,
	startPictureStore,
} from "./picture-store";

const SUBMISSIONS = "/api/gallery/submissions";
const FORM = "Send a screenshot or video";
/** The button, not the "Accepted" list; its shortcut is in the name. */
const ACCEPT = /^Accept(?!ed)/;
const AT_PHOTO = /[?&]photo=/;
/** Of the clip: 1280 × 720, three seconds. */
const CLIP_WIDTH = 1280;
/** Enough for three parts of 5 MiB. */
const PADDING_BYTES = 12 * 1024 * 1024;

/** Another sender per width: a player may send five a day. */
const PLAYERS: Record<Width, { sender: SessionRole; viewer: SessionRole }> = {
	desktop: { sender: "user2", viewer: "user" },
	phone: { sender: "user", viewer: "user2" },
};

interface Clip {
	bytes: Buffer;
	caption: string;
	store: PictureStore;
	width: Width;
}

interface Wall {
	images: { caption?: string | null; id: string; video?: object }[];
}

type Opener = (role: SessionRole, width: Width) => Promise<Screen>;

/**
 * The clip with an empty box after it, filled by `words`: big enough for
 * several parts, and another file for every width, as the server refuses a
 * video it has seen before.
 */
function clipOf(words: string): Buffer {
	const box = Buffer.alloc(PADDING_BYTES, words);
	box.writeUInt32BE(PADDING_BYTES, 0);
	box.write("free", 4, "latin1");
	return Buffer.concat([
		readFileSync(join(WEB_DIR, "e2e/social-proof/short-video.mp4")),
		box,
	]);
}

/** The picture of `caption` on the wall as everybody gets it. */
async function onWall(api: Api, { caption }: Clip) {
	const { body, status } = await api.get<Wall>(
		"/api/gallery/weare?order=added"
	);
	expect(status).toBe(200);
	return body.images.find((image) => image.caption === caption);
}

/** The browser really has the video, and it moves. */
async function expectPlaying(video: Locator, start: boolean) {
	await expect
		.poll(
			() => video.evaluate((node) => (node as HTMLVideoElement).videoWidth),
			SLOW
		)
		.toBe(CLIP_WIDTH);
	if (start) {
		await video.evaluate((node) => (node as HTMLVideoElement).play());
	}
	await expect
		.poll(
			() => video.evaluate((node) => (node as HTMLVideoElement).currentTime),
			SLOW
		)
		.toBeGreaterThan(0.5);
}

const partOf = (url: string) => new URL(url).searchParams.get("part");
const isPart = (url: URL) => url.pathname === `${SUBMISSIONS}/videos/part`;

/** Sent until the second part hangs, stopped there, and taken up again. */
async function stopAndGoOn({ page, press, shoot }: Screen, dialog: Locator) {
	const arrived = (part: string) =>
		page.waitForResponse(
			(res) =>
				isPart(new URL(res.url())) && partOf(res.url()) === part && res.ok(),
			SLOW
		);
	await page.route(isPart, async (route) => {
		// The second one gets no answer.
		if (partOf(route.request().url()) !== "2") {
			await route.continue();
		}
	});
	const others = Promise.all([arrived("1"), arrived("3")]);
	const button = dialog.getByRole("button", { name: "Send for review" });
	await expect(button).toBeEnabled(SLOW);
	await press(button);
	await others;
	await expect(dialog.getByText("Sending your video")).toBeVisible();
	await shoot("1141-sending");
	await press(dialog.getByRole("button", { exact: true, name: "Stop" }));
	await expect(dialog.getByText("Your video stopped on its way")).toBeVisible(
		SLOW
	);
	await shoot("1141-stopped");
	// Stopped by the player: that is no error.
	await expect(page.getByText("aborted")).toHaveCount(0);
	await page.unroute(isPart);

	const sent: (string | null)[] = [];
	page.on("request", (request) => {
		if (isPart(new URL(request.url()))) {
			sent.push(partOf(request.url()));
		}
	});
	await press(dialog.getByRole("button", { name: "Go on sending" }));
	return sent;
}

/** The player sends the video from the wall. */
async function send(clip: Clip, open: Opener) {
	const { bytes, caption, store, width } = clip;
	const screen = await open(PLAYERS[width].sender, width);
	const { api, page, shoot } = screen;
	await page.goto("/weare");
	const dialog = page.getByRole("dialog", { name: FORM });
	await pressToOpen(screen, page.getByRole("button", { name: FORM }), dialog);
	await expectPlace(dialog, width);
	// A clip of the Steam recorder: the form reads the year from its name.
	await dialog.locator('input[type="file"]').setInputFiles({
		buffer: bytes,
		mimeType: "video/mp4",
		name: "20250121193411_1.mp4",
	});
	await expect(dialog.getByLabel("Your video")).toBeVisible(SLOW);
	await expect(dialog.getByRole("combobox", { name: "Year" })).toContainText(
		"2025"
	);
	await dialog.getByLabel("Caption").fill(caption);
	await shoot("1141-form");
	const sentAgain = await stopAndGoOn(screen, dialog);

	// The player's own list opens, with the video in it.
	const mine = page.getByRole("dialog", { name: "My submissions" });
	await expect(mine.getByText(caption)).toBeVisible(SLOW);
	await expect(mine.getByText("Waiting for staff").first()).toBeVisible();
	await shoot("1141-sent");
	// Only the part that was missing.
	expect(sentAgain).toEqual(["2"]);

	const { body } = await api.get<{
		items: { caption: string | null; id: string }[];
	}>(`${SUBMISSIONS}/mine`);
	const id = body.items.find((one) => one.caption === caption)?.id;
	expect(store.waiting(`submissions/${id}.mp4`)?.equals(bytes)).toBe(true);
	expect(await onWall(api, clip)).toBeUndefined();
	const { user } = await me(api);
	await screen.context.close();
	return { id: id ?? "", sender: user.name };
}

/** Nobody but its sender and staff gets a video that waits. */
async function expectPrivate(id: string, { width }: Clip, open: Opener) {
	const { api, context } = await open(PLAYERS[width].viewer, width);
	const { status } = await api.get(`${SUBMISSIONS}/${id}/video`);
	expect([403, 404]).toContain(status);
	await context.close();
}

/** Moves through the queue to ours: the oldest one is first. */
async function findInQueue(page: Page, words: Locator, press: Screen["press"]) {
	const next = page.getByRole("button", { name: "Next screenshot" });
	await expect(next).toBeVisible(SLOW);
	await expect(async () => {
		if (!(await words.isVisible())) {
			await press(next);
		}
		await expect(words).toBeVisible({ timeout: 1000 });
	}).toPass({ timeout: 60_000 });
}

/** Staff watch it in the queue and accept it. */
async function accept(id: string, clip: Clip, open: Opener) {
	const { caption, store, width } = clip;
	const staff = await open("mod", width);
	const { page, press, shoot } = staff;
	await page.goto("/admin/gallery");
	const words = page.locator("main").getByText(caption, { exact: true });
	await findInQueue(page, words, press);
	await expect(page.getByText("For the We Are Titan wall")).toBeVisible();
	await expectPlaying(page.locator("main video"), true);
	await shoot("1141-queue");
	await press(page.getByRole("button", { name: ACCEPT }));
	await expect(
		page.getByText("Accepted. It is on the wall now.").first()
	).toBeVisible(SLOW);
	await expect(words).toHaveCount(0, SLOW);
	expect(store.waiting(`submissions/${id}.mp4`)).toBeUndefined();
	await staff.context.close();
}

/** Another player finds it on the wall and plays it. */
async function watch(clip: Clip, sender: string, open: Opener) {
	const { bytes, caption, store, width } = clip;
	const screen = await open(PLAYERS[width].viewer, width);
	const { api, page, press, shoot } = screen;
	await showStored(page, store);
	const image = await onWall(api, clip);
	const key = image?.id ?? "";
	expect(image?.video).toBeDefined();
	expect(store.open(`gallery/weare/video/${key}.mp4`)?.equals(bytes)).toBe(
		true
	);

	// The link of the player's list: the wall opens with it.
	await page.goto(`/weare?photo=${key}`);
	const video = page.locator("video");
	await expect(video).toHaveAttribute(
		"src",
		`${MEDIA}/gallery/weare/video/${key}.mp4`,
		SLOW
	);
	await page.keyboard.press("Escape");
	await expect(video).toHaveCount(0, SLOW);

	const tile = page.getByRole("button", { name: `Open video. ${caption}` });
	await expect(tile).toBeVisible(SLOW);
	await tile.scrollIntoViewIfNeeded();
	await expect(tile.getByText("0:03")).toBeVisible();
	await expect
		.poll(
			() =>
				tile
					.locator("img")
					.evaluate((node) => (node as HTMLImageElement).naturalWidth),
			SLOW
		)
		.toBeGreaterThan(0);
	await shoot("1141-wall");
	await press(tile);
	await expect(page).toHaveURL(AT_PHOTO, SLOW);
	await expectPlaying(video, false);
	await expect(page.getByText(`By ${sender}`).first()).toBeVisible();
	await shoot("1141-playing");
	await screen.context.close();
}

test("a player's video plays on the photo wall (#1141)", async ({
	browser,
}) => {
	test.setTimeout(900_000);
	onlyLocal();
	const open: Opener = (role, width) => openScreen(browser, role, width);
	const store = await startPictureStore();
	try {
		const { api, context } = await open("user", "desktop");
		const status = await api.get<{ videos: boolean }>(`${SUBMISSIONS}/status`);
		expect(
			status.body.videos,
			"The API has no picture bucket: start it with the MEDIA_S3_* settings of .github/workflows/e2e-one.yml"
		).toBe(true);
		await context.close();
		for (const width of WIDTHS) {
			await test.step(width, async () => {
				const caption = `Triple airshot, run ${runId()} ${width}`;
				const clip: Clip = { bytes: clipOf(caption), caption, store, width };
				const { id, sender } = await send(clip, open);
				await expectPrivate(id, clip, open);
				await accept(id, clip, open);
				await watch(clip, sender, open);
			});
		}
	} finally {
		await store.close();
	}
});

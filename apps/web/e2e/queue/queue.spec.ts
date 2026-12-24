// The server queue (#510), as two demo players see it: one on a desktop and
// one on a phone wait for a playlist that is short of players, the second one
// completes the game, both get a place on the same server, a refresh keeps
// it, "Not now" gives it back, and the queue ends once the server reports the
// player. The game server is a demo one registered here and speaks through the
// plugin's heartbeat; no game starts. It leaves that server behind, so it runs
// alone and is no part of a full run.
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { expect, type Locator, type Page, test } from "@playwright/test";

import { BASE_URL, SCREENSHOT_DIR } from "../env";
import { forceTheme } from "../fixtures";
import {
	type Api,
	clearRewards,
	me,
	openSession,
	type Session,
} from "../flows/helpers";

const SHOTS = join(SCREENSHOT_DIR, "queue");
const DESKTOP = { height: 900, width: 1440 };
const PHONE = { height: 844, width: 390 };
const PLAYLIST = "Queue Walk";
const PICK_KEY = "titan.play.playlist";
/** Three strangers play; a game needs five. */
const STRANGERS = [1, 2, 3].map((n) => `7656119890000000${n}`);
const ONE_MORE = /^1 more player to start/;
const KEPT = /your place is kept for/;
const READY = /is ready$/;

const bar = (page: Page) => page.getByRole("region", { name: "Server queue" });
const card = (page: Page) =>
	page.getByRole("region", { name: `Play ${PLAYLIST}` });

const queue = async (api: Api) =>
	(
		await api.get<{ match: { connectUrl: string } | null; state: string }>(
			"/api/servers/queue"
		)
	).body;

async function shoot(page: Page, name: string) {
	await page.waitForTimeout(600);
	await page.screenshot({
		animations: "disabled",
		path: join(SHOTS, `${name}.png`),
	});
}

/** A demo game server; the answer says who is on it, as the plugin does. */
async function gameServer(staff: Session) {
	const made = await staff.api.send<{ token: string }>(
		"POST",
		"/api/servers/admin/registry",
		{ address: `203.0.113.51:${27_100 + (Date.now() % 800)}`, region: "SEA" }
	);
	expect(made.status, JSON.stringify(made.body)).toBe(201);
	return async (steamIds: string[]) => {
		const res = await staff.context.request.post("/api/game/v1/heartbeat", {
			data: {
				hostname: `${PLAYLIST} #1`,
				map: "cp_dustbowl",
				playerList: steamIds.map((steamId) => ({
					class: 3,
					sessionTime: 60,
					steamId,
					team: 2,
				})),
				players: steamIds.length,
				slots: 24,
			},
			headers: { authorization: `Bearer ${made.body.token}`, origin: BASE_URL },
		});
		expect(res.status(), await res.text()).toBe(200);
	};
}

/** The Play page with the playlist on the stage (the list is kept a minute). */
async function openPlay({ api, page }: Session, size: typeof DESKTOP) {
	await page.setViewportSize(size);
	await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [
		PICK_KEY,
		"queue-walk",
	] as const);
	await clearRewards(api);
	await forceTheme(page, "dark");
	await expect(async () => {
		await page.goto("/servers");
		await expect(card(page)).toBeVisible({ timeout: 10_000 });
	}).toPass({ timeout: 120_000 });
}

test.beforeAll(() => {
	mkdirSync(SHOTS, { recursive: true });
});

test("two players queue, get one server and connect (#510)", async ({
	browser,
}) => {
	test.setTimeout(300_000);
	// Nothing here may ever touch a real server: a local site, a seeded one.
	expect(["127.0.0.1", "localhost"]).toContain(new URL(BASE_URL).hostname);
	const staff = await openSession(browser, "admin");
	const desktop = await openSession(browser, "user");
	const phone = await openSession(browser, "user2", { touch: true });
	const report = await gameServer(staff);
	const button = (on: Locator, name: string) =>
		on.getByRole("button", { name });

	await report(STRANGERS);
	await openPlay(desktop, DESKTOP);
	await openPlay(phone, PHONE);

	// 1. The first player waits, also on another page and after a refresh.
	await report(STRANGERS);
	await button(card(desktop.page), "Join queue").click();
	await expect(bar(desktop.page).getByText(ONE_MORE)).toBeVisible();
	await expect(button(card(desktop.page), "Leave queue")).toBeVisible();
	await shoot(desktop.page, "01-waiting-desktop");
	await desktop.page.goto("/inventory");
	await expect(bar(desktop.page).getByText(ONE_MORE)).toBeVisible({
		timeout: 30_000,
	});
	expect((await queue(desktop.api)).state).toBe("waiting");

	// 2. The second one completes the game: both get the same server.
	await button(card(phone.page), "Join queue").tap();
	await expect(bar(phone.page).getByText(READY)).toBeVisible();
	await shoot(phone.page, "02-ready-phone");
	await expect(bar(desktop.page).getByText(READY)).toBeVisible({
		timeout: 30_000,
	});
	await shoot(desktop.page, "03-ready-desktop");
	const [mine, theirs] = await Promise.all([
		queue(desktop.api),
		queue(phone.api),
	]);
	expect(mine.match?.connectUrl).toContain("203.0.113.51:");
	expect(mine.match?.connectUrl).toBe(theirs.match?.connectUrl);

	// 3. One says no: the place is free and the bar is gone.
	await button(bar(phone.page), "Not now").tap();
	await expect(bar(phone.page)).toBeHidden();
	expect((await queue(phone.api)).state).toBe("idle");

	// 4. The other one is connected by itself, once: a refresh keeps the place.
	await expect(bar(desktop.page).getByText(KEPT)).toBeVisible({
		timeout: 30_000,
	});
	await shoot(desktop.page, "04-connecting-desktop");
	await desktop.page.reload();
	await expect(bar(desktop.page).getByText(KEPT)).toBeVisible({
		timeout: 30_000,
	});

	// 5. The server reports the player: the queue is done.
	const { profile } = await me(desktop.api);
	await report([...STRANGERS, profile.steamId]);
	await expect(bar(desktop.page)).toBeHidden({ timeout: 30_000 });
	expect((await queue(desktop.api)).state).toBe("idle");

	await Promise.all(
		[staff, desktop, phone].map((session) => session.context.close())
	);
});

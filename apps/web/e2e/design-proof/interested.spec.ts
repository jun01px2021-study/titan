// "Interested" (#1922) as a demo player sees it: on a server's page, on a
// mission's page and on the Play page's playlist, who is interested, the
// notice once enough are, its Join button and the way out again. The game
// server is a demo one registered here; this file sends the plugin's reports
// and no game starts.
import { expect, type Locator, type Page, test } from "@playwright/test";

import { BASE_URL, ROLE_USERS } from "../env";
import { clickUntil, me, runId, type Session } from "../flows/helpers";
import { SLOW, write } from "../social-proof/kit";
import { inDatabase } from "../two-step/kit";
import { dialogWith, enter, shoot } from "./kit";

test.describe.configure({ mode: "default" });

const KEY = ROLE_USERS.user2;
const MISSION_PAGE = "/leaderboards/missions/mvm_decoy_advanced2";
const NOTICE = "servers.interested";
const PICK_KEY = "titan.play.playlist";
/** The pages keep their list of servers for up to a minute. */
const PATIENCE = { timeout: 120_000 };

/** Nobody is interested in anything: an earlier run may have stopped. */
const START_CLEAN = "await db.ServerInterestModel.deleteMany({});";
/**
 * Four others press before this player: three demo players, and one without a
 * public profile, who is only counted.
 */
const OTHERS_PRESS = `
	const others = await db.UserModel.find({
		steamId: { $in: [20, 21, 22].map((n) => demoSteamId(n)) },
	}).lean();
	const rows = [
		...others.map(({ _id, steamId }) => ({ steamId, userId: _id })),
		{ steamId: "76561198900000021", userId: new db.mongoose.Types.ObjectId() },
	];
	await db.ServerInterestModel.create(
		rows.map((row, n) => ({
			...row,
			createdAt: new Date(Date.now() - n * 60_000),
			expiresAt: new Date(Date.now() + 50 * 60_000),
			target: process.env.TARGET,
		}))
	);
	console.log("pressed=" + rows.length);
`;

interface Notice {
	href: string | null;
	title: string;
	type: string;
}

/** The panel, on the page or in a part of it. */
const panelIn = (where: Locator | Page) =>
	where.getByRole("region", { name: "Interested players" });
const interested = (panel: Locator) =>
	panel.getByRole("button", { exact: true, name: "Interested" });
const notAnyMore = (panel: Locator) =>
	panel.getByRole("button", { name: "Not interested any more" });
const connect = (where: Locator) => where.locator('a[href^="steam://"]');

/** An empty demo server with the mission on, and its plugin's report. */
async function gameServer({ api, context }: Session, name: string) {
	const { server, token } = await write<{
		server: { id: string };
		token: string;
	}>(api, "POST", "/api/servers/admin/registry", {
		address: `203.0.113.53:${27_100 + (Date.now() % 800)}`,
		region: "SEA",
		tags: ["mvm"],
	});
	const report = async () => {
		const res = await context.request.post("/api/game/v1/heartbeat", {
			data: {
				hostname: `${name} #1`,
				map: "mvm_decoy",
				mission: "advanced2",
				playerList: [],
				players: 0,
				slots: 10,
			},
			headers: { authorization: `Bearer ${token}`, origin: BASE_URL },
		});
		expect(res.status(), await res.text()).toBe(200);
	};
	/** Opens the page until it knows the server. */
	const open = (page: Page, path: string, shown: Locator) =>
		expect(async () => {
			await report();
			await page.goto(path);
			await expect(shown).toBeVisible({ timeout: 10_000 });
		}).toPass(PATIENCE);
	return { id: server.id, open };
}

test("interested players find each other and join (#1922)", async ({
	browser,
}) => {
	test.setTimeout(300_000);
	const staff = await enter(browser, "admin");
	const { api, context, page } = await enter(browser, "user2");
	const run = runId();
	const playlist = `Walk ${run}`;
	const player = await me(api);
	inDatabase("start clean", START_CLEAN, { KEY });
	const server = await gameServer(staff, playlist);
	const main = page.getByRole("main").first();

	const notices = async () =>
		(
			await api.get<{ items: Notice[] }>("/api/core/notifications?limit=50")
		).body.items.filter(
			({ title, type }) => type === NOTICE && title.includes(playlist)
		);

	await test.step("a server's page: press, and see who", async () => {
		const panel = panelIn(page);
		await server.open(page, `/servers/${server.id}`, panel);
		await expect(panel.getByText("Nobody is interested yet")).toBeVisible();
		await expect(panel.getByText("At 5 players")).toBeVisible();
		await shoot(page, "1922-server-empty", panel);

		await clickUntil(interested(panel), notAnyMore(panel));
		const count = panel.getByRole("button", { name: "1 of 5 interested" });
		await expect(count).toBeVisible(SLOW);
		await expect(panel.getByText("or when you join or leave")).toBeVisible();
		await expect(connect(panel)).toHaveCount(0);
		await shoot(page, "1922-server-mine", panel);

		const who = dialogWith(page, "Players with a private profile");
		await clickUntil(count, who);
		await expect(
			who.getByRole("link", { name: player.user.name })
		).toBeVisible();
		await shoot(page, "1922-who");
		await page.keyboard.press("Escape");
		await expect(who).toBeHidden();
	});

	await test.step("a mission's page has it too", async () => {
		const panel = panelIn(page);
		await server.open(page, MISSION_PAGE, panel);
		await clickUntil(interested(panel), notAnyMore(panel));
		await expect(panel.getByText("1 of 5 interested")).toBeVisible(SLOW);
		await shoot(page, "1922-mission", panel);
	});

	const card = page.getByRole("region", { name: `Play ${playlist}` });
	await test.step("a playlist: the fifth player completes it", async () => {
		const key = `walk-${run}`;
		inDatabase("four others press", OTHERS_PRESS, {
			KEY,
			TARGET: `mode:${key}`,
		});
		await page.addInitScript(
			([name, value]) => localStorage.setItem(name, value),
			[PICK_KEY, key] as const
		);
		await server.open(page, "/servers", card);
		const panel = panelIn(card);
		await expect(panel.getByText("4 of 5 interested")).toBeVisible(SLOW);
		await shoot(page, "1922-playlist-four", panel);
		expect(await notices()).toEqual([]);

		await clickUntil(interested(panel), notAnyMore(panel));
		await expect(panel.getByText("5 interested", { exact: true })).toBeVisible(
			SLOW
		);
		await expect(connect(panel)).toBeVisible(SLOW);
		await shoot(page, "1922-playlist-full", panel);

		const who = dialogWith(page, "Players with a private profile");
		await clickUntil(panel.getByRole("button", { name: "5 interested" }), who);
		await expect(who.getByText("And 1 private profile.")).toBeVisible();
		await shoot(page, "1922-who-full");
		await page.keyboard.press("Escape");
		await expect(who).toBeHidden();
	});

	await test.step("one notice, with Join on it", async () => {
		const [notice, ...more] = await notices();
		expect(more).toEqual([]);
		expect(notice?.title).toBe(`Enough players for ${playlist}`);
		await page.goto("/notifications");
		const row = main.getByText(notice?.title ?? "").first();
		await expect(row).toBeVisible(SLOW);
		await expect(connect(main).first()).toBeVisible(SLOW);
		await shoot(page, "1922-notice", row);

		// The notice itself opens the Play page on the playlist.
		await server.open(page, notice?.href ?? "", card);
		await expect(connect(panelIn(card))).toBeVisible(SLOW);
	});

	await test.step("and the player can end it", async () => {
		const panel = panelIn(card);
		await clickUntil(notAnyMore(panel), interested(panel));
		await expect(panel.getByText("4 of 5 interested")).toBeVisible(SLOW);
		// Switching it off tells nobody.
		expect(await notices()).toHaveLength(1);
	});

	inDatabase("tidy up", START_CLEAN, { KEY });
	await Promise.all([staff.context.close(), context.close()]);
});

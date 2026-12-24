// The `!dailies` menu (titantf/titan#1954): today's tasks, and the rewards that
// have a Claim button on the website, each paid once.
//
// Run: bun test src/services/game/player-menus/dailies.test.ts
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	GamePlaytimeDayModel,
	InventoryItemModel,
	LedgerEntryModel,
	ProfileModel,
	RateLimitModel,
	StoreItemModel,
} from "@hype/db";
import { PlayerMenuActResponse, PlayerMenuScreen } from "@hype/game-contract";

import type { App } from "../../../app";
import { STEAM_GROUP_GID } from "../../commerce/constants";
import { setSteamGroupReader } from "../../commerce/steam-group";
import { clearCache } from "../../stats/cache";
import {
	A,
	B,
	getJson,
	resetPlayersChat,
	setupPlayersChat,
} from "../players-chat/testing";
import { DAY_MS, daysBefore } from "../players-chat/util";
import { createSimServer, type SimServer } from "../testing/sim";

const HOUR_MS = 3_600_000;
const GROUP = "collect:steamGroup";
const AGAIN = /^Steam group: again in /;

let app: App;
let sim: SimServer;

const steamSays = (gids: string[]) =>
	setSteamGroupReader(() =>
		Promise.resolve({
			response: { groups: gids.map((gid) => ({ gid })), success: true },
		})
	);

beforeAll(async () => {
	app = await setupPlayersChat();
}, 120_000);

beforeEach(async () => {
	await resetPlayersChat();
	clearCache("steam-group:");
	steamSays([STEAM_GROUP_GID]);
	sim = await createSimServer(app);
	sim.connect(A);
	await sim.flush();
});

afterAll(() => {
	setSteamGroupReader(null);
	clearCache("steam-group:");
});

const setProfile = (fields: Record<string, unknown>) =>
	ProfileModel.updateOne({ steamId: A }, { $set: fields });

const gemsOf = async () =>
	(await ProfileModel.findOne({ steamId: A }).lean())?.gems ?? 0;

const groupPayments = () =>
	LedgerEntryModel.countDocuments({ reason: "progression.daily.steamGroup" });

const itemsOf = () => InventoryItemModel.countDocuments({ steamId: A });

const read = (page: string, steamId = A) =>
	getJson(
		sim,
		`/players/${steamId}/menus/dailies?page=${encodeURIComponent(page)}`
	);

const statusOf = async (page: string) => (await read(page)).status;

async function screenOf(page = ""): Promise<PlayerMenuScreen> {
	const { body, status } = await read(page);
	expect(status).toBe(200);
	return PlayerMenuScreen.parse(body);
}

const textsOf = (screen: PlayerMenuScreen) =>
	screen.rows.map(({ text }) => text);

const pick = (
	action: string,
	{
		key = crypto.randomUUID(),
		page = "",
		steamId = A,
	}: { key?: string; page?: string; steamId?: string } = {}
) =>
	sim.request("POST", "/player-menu", {
		action,
		key,
		menu: "dailies",
		page,
		steamId,
	});

async function codeOf(answer: Response): Promise<string> {
	const body = (await answer.json()) as { error: { code: string } };
	return `${answer.status} ${body.error.code}`;
}

/** Hours played yesterday, and the items of the weekly rewards. */
async function playedHours(hours: number) {
	const now = new Date();
	await GamePlaytimeDayModel.create({
		day: daysBefore(now, 1),
		expiresAt: new Date(now.getTime() + 30 * DAY_MS),
		red: hours * 3600,
		steamId: A,
		total: hours * 3600,
	});
	await StoreItemModel.create([
		{ legacyId: 2517, name: "Epic Chest", quality: "Epic" },
		{ legacyId: 2518, name: "Legendary Chest", quality: "Legendary" },
		{ legacyId: 3473, name: "Supply Drop Fragments", quality: "Legendary" },
	]);
}

describe("the pages", () => {
	test("what can be collected first, then open tasks, the week, and done tasks with their time left", async () => {
		await setProfile({
			activityStreak: 7,
			"daily.like": new Date(Date.now() - 2 * HOUR_MS),
		});
		const screen = await screenOf();
		expect(textsOf(screen)).toEqual([
			"Collect 5 gems: Steam group",
			"Website visit: 10 gems",
			"Comment: 3 gems",
			"Post: 70 gems + Uncommon Chest",
			"Arcade: 5 gems",
			"Forum thread: 20 gems",
			"Forum comment: 3 gems",
			"Forum reaction: 2 gems",
			"Weekly playtime: 0 h",
			"Like: again in 22 h",
		]);
		expect(screen.rows[0]).toMatchObject({
			id: GROUP,
			kind: "act",
			yes: "Collect",
		});
		expect(screen.text).toStartWith("1 of 9 done, 118 gems left to get.");
		expect(screen).toMatchObject({ site: "/dailies", title: "Daily tasks" });
	});

	test("a task says what to do, and opens the page where it is done", async () => {
		await setProfile({ activityStreak: 3 });
		const post = await screenOf("t:post");
		expect(post.text).toContain("Day 3 of 7 pays 30 gems.");
		expect(post.rows).toMatchObject([{ id: "/activity", kind: "site" }]);

		await setProfile({ "daily.post": new Date() });
		const done = await screenOf("t:post");
		expect(done.text).toContain("Done. Opens again in 1 d.");
		expect(done.rows).toEqual([]);
	});

	test("the weekly rewards with the hours so far", async () => {
		await playedHours(12.5);
		await setProfile({ "weekly.h5": 1 });
		expect(textsOf(await screenOf("week"))).toEqual([
			"10 hours: collected",
			"25 hours: 12.5 h so far",
			"50 hours: 12.5 h so far",
		]);
		const tier = await screenOf("w:h25");
		expect(tier.text).toContain("Legendary Chest + 2x Supply Drop Fragments");
		expect(tier.text).toContain("You played 12.5 of 25 hours.");
	});

	test("an unknown page is not there", async () => {
		const pages = await Promise.all(["t:nothing", "w:h99", "x"].map(statusOf));
		expect(pages).toEqual([404, 404, 404]);
	});

	test("only for a player on the server", async () => {
		const elsewhere = await createSimServer(app);
		elsewhere.connect(B);
		await elsewhere.flush();
		expect((await read("", B)).status).toBe(403);
		expect((await pick(GROUP, { steamId: B })).status).toBe(403);
	});
});

describe("the Steam group reward", () => {
	test("pays a member once a day", async () => {
		const before = await gemsOf();
		const key = crypto.randomUUID();
		const answer = await pick(GROUP, { key });
		expect(answer.status).toBe(200);
		const { message, screen } = PlayerMenuActResponse.parse(
			await answer.json()
		);
		expect(message).toBe("You got 5 gems for being in our Steam group.");
		expect(textsOf(screen).some((text) => AGAIN.test(text))).toBe(true);

		// The same confirm sent again, then a new one.
		expect((await pick(GROUP, { key })).status).toBe(200);
		expect(await codeOf(await pick(GROUP))).toBe("409 ON_COOLDOWN");
		expect((await gemsOf()) - before).toBe(5);
		expect(await groupPayments()).toBe(1);
	});

	test("many at the same time pay once", async () => {
		const before = await gemsOf();
		const answers = await Promise.all(
			Array.from({ length: 5 }, () => pick(GROUP))
		);
		expect(answers.filter(({ status }) => status === 200)).toHaveLength(1);
		expect((await gemsOf()) - before).toBe(5);
		expect(await groupPayments()).toBe(1);
	});

	test("nothing for a player who is not in the group", async () => {
		steamSays([]);
		expect(await codeOf(await pick(GROUP))).toBe("403 NOT_IN_GROUP");
		expect(await groupPayments()).toBe(0);
	});

	test("the website's limit counts here too", async () => {
		const profile = await ProfileModel.findOne({ steamId: A }).lean();
		await RateLimitModel.create({
			count: 20,
			key: `progression.daily:u:${String(profile?.userId)}`,
			resetAt: new Date(Date.now() + 60_000),
		});
		expect(await codeOf(await pick(GROUP))).toBe("429 RATE_LIMITED");
		expect(await groupPayments()).toBe(0);
	});
});

describe("the weekly rewards", () => {
	test("a reached one is collected once", async () => {
		await playedHours(10);
		expect((await screenOf()).rows[0]).toMatchObject({
			id: "collect:h10",
			kind: "act",
			text: "Collect: 10 hours of play",
		});
		const answer = await pick("collect:h10", { page: "week" });
		expect(answer.status).toBe(200);
		const { message, screen } = PlayerMenuActResponse.parse(
			await answer.json()
		);
		expect(message).toContain("Epic Chest + Supply Drop Fragment");
		expect(screen.page).toBe("week");
		expect(textsOf(screen)[0]).toBe("10 hours: collected");
		const items = await itemsOf();
		expect(items).toBe(2);

		expect(await codeOf(await pick("collect:h10"))).toBe("409 ALREADY_CLAIMED");
		expect(await itemsOf()).toBe(items);
	});

	test("not before the hours are reached", async () => {
		await playedHours(9);
		expect(await codeOf(await pick("collect:h10"))).toBe("409 NOT_EARNED");
		expect(await itemsOf()).toBe(0);
	});
});

test("tasks that are done on the website can not be collected in game", async () => {
	const before = await gemsOf();
	const actions = ["collect:visit", "collect:comment", "visit", "t:post"];
	const codes = await Promise.all(
		actions.map(async (action) => codeOf(await pick(action)))
	);
	expect(new Set(codes)).toEqual(new Set(["400 BAD_REQUEST"]));
	expect(await gemsOf()).toBe(before);
});

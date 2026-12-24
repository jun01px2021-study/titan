// The `!advent` menu (titantf/titan#1954): a door pays once however often it is
// opened, a shut one keeps its secret, and what it says in and out of season.
// HTTP tests use a calendar around the real clock, season tests a fixed one.
//
// Run: bun test src/services/game/player-menus/advent.test.ts
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
	AdventCalendarModel,
	AdventClaimModel,
	ProfileModel,
	RateLimitModel,
	ServerPlaytimeModel,
} from "@hype/db";
import { PlayerMenuActResponse, PlayerMenuScreen } from "@hype/game-contract";

import type { App } from "../../../app";
import {
	holdings,
	makeCalendar,
	makeCalendarAroundNow,
	makeItem,
	setPlayed,
} from "../../advent/testing";
import {
	A,
	B,
	getJson,
	PLAYERS_CHAT_MODELS,
	resetPlayersChat,
} from "../players-chat/testing";
import { utcDay } from "../players-chat/util";
import { setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import type { MenuPlayer, MenuScreen } from "./types";

const HALF_HOUR = 30 * 60;
const SECRET_ITEM = "Secret Sleigh Bell";

let app: App;
let sim: SimServer;
let player: MenuPlayer;
// Loaded after setupGameTests: the services read the test env on import.
let menu: typeof import("./advent");

beforeAll(async () => {
	app = await setupGameTests([
		...PLAYERS_CHAT_MODELS,
		"AdventCalendar",
		"AdventClaim",
	]);
	menu = await import("./advent");
}, 120_000);

beforeEach(async () => {
	await resetPlayersChat();
	sim = await createSimServer(app);
	sim.connect(A);
	await sim.flush();
	const profile = await ProfileModel.findOne({ steamId: A }).lean();
	if (!profile?.userId) {
		throw new Error("the player has no account");
	}
	const { userId } = profile;
	player = {
		actor: { id: String(userId), role: "user", steamId: A },
		steamId: A,
		userId,
	};
	await setTotalHours(20);
});

const setTotalHours = (hours: number) =>
	ServerPlaytimeModel.updateOne(
		{ steamId: A },
		{ $set: { total: hours * 3600, userId: player.userId } },
		{ upsert: true }
	);

const playToday = (seconds: number) =>
	setPlayed(A, utcDay(new Date()), seconds);
const ids = (screen: Pick<MenuScreen, "rows">) =>
	screen.rows.map((row) => row.id);

async function read(page = ""): Promise<PlayerMenuScreen> {
	const { body, status } = await getJson(
		sim,
		`/players/${A}/menus/advent?page=${encodeURIComponent(page)}`
	);
	expect(status).toBe(200);
	return PlayerMenuScreen.parse(body);
}

const send = (action: string, { page = "", server = sim, steamId = A } = {}) =>
	server.request("POST", "/player-menu", {
		action,
		key: crypto.randomUUID(),
		menu: "advent",
		page,
		steamId,
	});

async function act(action: string, page = "") {
	const answer = await send(action, { page });
	expect(answer.status).toBe(200);
	return PlayerMenuActResponse.parse(await answer.json());
}

/** "409 ADVENT_NEED_PLAY": the answer to an action that is refused. */
async function refusal(action: string): Promise<string> {
	const answer = await send(action);
	const body = (await answer.json()) as { error: { code: string } };
	return `${answer.status} ${body.error.code}`;
}

/** What the doors paid this player; no test here opens one with gems. */
async function paid() {
	const viewer = { steamId: A, userId: String(player.userId) };
	const { claims, ledger } = await holdings(viewer);
	const rows = ledger.filter((row) => row.reason === "advent.door");
	return {
		claims: claims.length,
		credits: rows.reduce((sum, row) => sum + row.delta, 0),
		rows: rows.length,
	};
}

/** Today is door 12 of a calendar that was live from door 1. */
async function calendarToday(liveDaysAgo = 11) {
	const item = await makeItem(SECRET_ITEM);
	await makeCalendarAroundNow({
		liveDaysAgo,
		rewards: {
			9: [{ amount: 4300, kind: "credits" }],
			10: [{ itemId: item._id, kind: "item", quantity: 2 }],
			12: [{ amount: 1500, kind: "credits" }],
			13: [{ itemId: item._id, kind: "item", quantity: 2 }],
			25: [{ amount: 3, kind: "plus" }],
		},
		todayDoor: 12,
	});
}

describe("today's door", () => {
	beforeEach(() => calendarToday());

	test("says how much play is missing, and can not be opened before", async () => {
		await playToday(12 * 60);
		const screen = await read();
		expect(screen).toMatchObject({ site: "/advent", title: "Advent Calendar" });
		expect(screen.text).toContain(
			"Door 12 opens after 30 min of play today. You have 12 min."
		);
		expect(screen.text).toContain("The next door opens in ");
		expect(screen.text).toContain("You opened 0 of 12 doors so far.");
		expect(ids(screen)).toEqual(["missed", "rules"]);
		expect(await refusal("open:12")).toBe("409 ADVENT_NEED_PLAY");
		expect(await paid()).toMatchObject({ claims: 0, credits: 0 });
	});

	test("opened twice, it pays once and says so", async () => {
		await playToday(HALF_HOUR);
		const before = await read();
		expect(before.text).toContain("Door 12 is ready to open.");
		expect(before.rows[0]).toMatchObject({
			id: "open:12",
			kind: "act",
			text: "Open door 12",
			yes: "Open",
		});
		expect(before.rows[0]?.confirm).toContain("Open door 12?");
		const first = await act("open:12");
		expect(first.message).toBe("Door 12 is open. You got $15.00 credits.");
		expect(first.screen.text).toContain("You got $15.00 credits.");
		expect(ids(first.screen)).toEqual(["missed", "doors", "rules"]);
		const second = await act("open:12");
		expect(second.message).toBe(
			"Door 12 was open already. It gave you $15.00 credits."
		);
		expect(await paid()).toEqual({ claims: 1, credits: 1500, rows: 1 });
	});

	test("six opens at once pay once", async () => {
		await playToday(HALF_HOUR);
		await Promise.all(Array.from({ length: 6 }, () => send("open:12")));
		// A racer may run out of transaction retries: the door is open after this.
		await act("open:12");
		expect(await paid()).toEqual({ claims: 1, credits: 1500, rows: 1 });
	});

	test("under 5 hours of play the confirm says it gives credits only", async () => {
		await playToday(HALF_HOUR);
		const full = await read();
		expect(full.rows[0]?.confirm).not.toContain("credits only");
		await setTotalHours(2);
		const small = await read();
		expect(small.rows[0]?.confirm).toContain("credits only, and you have 2 h.");
	});
});

describe("earlier and missed doors", () => {
	test("a missed door uses 30 more minutes of the day, each one once", async () => {
		await calendarToday();
		await playToday(HALF_HOUR + 18 * 60);
		const short = await read("missed");
		expect(short.title).toBe("Advent Calendar -> Missed doors");
		expect(short.text).toContain("You have 18 of 30 min.");
		expect(short.rows).toHaveLength(11);
		expect(short.rows.every((row) => row.kind === "info")).toBe(true);

		await playToday(2 * HALF_HOUR);
		expect((await read()).rows[1]?.text).toBe("Missed doors: 11 (1 ready)");
		expect((await read("missed")).rows[8]?.id).toBe("open:9");
		const done = await act("open:9", "missed");
		expect(done.message).toBe("Door 9 is open. You got $43.00 credits.");
		expect(done.screen.page).toBe("missed");
		expect(ids(done.screen)).not.toContain("open:9");
		await act("open:9", "missed");
		expect(await refusal("open:10")).toBe("409 ADVENT_NEED_PLAY");
		// Today's door still has its own 30 minutes.
		await act("open:12");
		expect(await paid()).toEqual({ claims: 2, credits: 5800, rows: 2 });
	});

	test("what earlier doors gave, the newest first, with a page for each", async () => {
		await calendarToday();
		await playToday(3 * HALF_HOUR);
		await act("open:12");
		await act("open:10");
		const list = await read("doors");
		expect(list.rows.map(({ id, kind, text }) => [id, kind, text])).toEqual([
			["d:12", "page", "Door 12: $15.00 credits"],
			["d:10", "page", "Door 10: 2 Secret Sleigh Bells"],
		]);
		const door = await read("d:10");
		expect(door.title).toBe("Advent Calendar -> Door 10");
		expect(door.text).toBe(
			"Flavour of door 10\n\nYou got:\n2 Secret Sleigh Bells"
		);
	});

	test("snowed-in doors: only the oldest can be dug out", async () => {
		await calendarToday(4);
		await playToday(HALF_HOUR);
		const { rows, text } = await read("missed");
		expect(text).toContain("Snowed in: each day you play 30 min");
		expect(rows.slice(0, 2)).toMatchObject([
			{ id: "open:1", kind: "act", text: "Dig out door 1", yes: "Dig out" },
			{ kind: "info", off: true, text: "Door 2: snowed in" },
		]);
		expect(await refusal("open:2")).toBe("409 ADVENT_SNOW_ORDER");
		await act("open:1", "missed");
		expect(await refusal("open:2")).toBe("409 ADVENT_SNOW_NEED_PLAY");
		expect(await paid()).toEqual({ claims: 1, credits: 1000, rows: 1 });
	});
});

describe("what it refuses", () => {
	beforeEach(async () => {
		await calendarToday();
		await playToday(2 * HALF_HOUR);
	});

	test("no page names what a shut door holds", async () => {
		await act("open:12");
		const pages = await Promise.all(
			["", "missed", "doors", "rules", "d:12"].map(read)
		);
		const all = JSON.stringify(pages);
		// Door 9, doors 10 and 13, and the last door.
		for (const secret of ["43.00", SECRET_ITEM, "Titan+", "month"]) {
			expect(all).not.toContain(secret);
		}
		for (let day = 1; day <= 25; day += 1) {
			expect(all.includes(`Flavour of door ${day}\\n`)).toBe(day === 12);
		}
		const shut = await Promise.all(
			["d:9", "d:13", "d:0", "d:26", "nothing", "constructor"].map((page) =>
				getJson(sim, `/players/${A}/menus/advent?page=${page}`)
			)
		);
		expect(shut.map(({ status }) => status)).toEqual(shut.map(() => 404));
		expect(JSON.stringify(shut)).not.toContain(SECRET_ITEM);
	});

	test("a door of another day, and actions that are not one", async () => {
		expect(await refusal("open:13")).toBe("409 ADVENT_DOOR_NOT_YET");
		const bad = ["open:0", "open:26", "open:012", "open:12x", "d:12"];
		expect(await Promise.all(bad.map(refusal))).toEqual(
			bad.map(() => "400 BAD_REQUEST")
		);
		expect(await paid()).toMatchObject({ claims: 0 });
	});

	test("shares the website's limit of 20 opens a minute", async () => {
		await RateLimitModel.create({
			count: 20,
			key: `advent.open:u:${player.userId}`,
			resetAt: new Date(Date.now() + 60_000),
		});
		expect(await refusal("open:12")).toBe("429 RATE_LIMITED");
		expect(await paid()).toMatchObject({ claims: 0 });
	});

	test("only for a player on the server", async () => {
		sim.connect(B);
		await sim.flush();
		const server = await createSimServer(app);
		const other = await getJson(server, `/players/${B}/menus/advent`);
		expect(other.status).toBe(403);
		expect((await send("open:12", { server })).status).toBe(403);
		expect(await paid()).toMatchObject({ claims: 0 });
	});
});

// Another year than the default calendar's: nothing may be fixed to one.
describe("in and out of season", () => {
	const at = (iso: string) => new Date(iso);
	const screenAt = (iso: string, page = "") =>
		menu.adventScreen(player, page, at(iso));
	const textAt = async (iso: string, page = "") =>
		(await screenAt(iso, page)).text?.join("\n") ?? "";
	const openAt = (iso: string, day = 25) =>
		menu.adventAct(player, { action: `open:${day}` }, at(iso));

	beforeEach(async () => {
		await makeCalendar({
			firstDate: "2031-12-01",
			liveAt: at("2031-12-01T00:00:00.000Z"),
			streakReward: [{ flairId: "frame-ring", kind: "flair" }],
			year: 2031,
		});
	});

	test("before door 1: when it opens, and nothing to open", async () => {
		const soon = "2031-11-28T00:00:00.000Z";
		expect(await textAt(soon)).toBe("The first door opens in 3 d.");
		expect(ids(await screenAt(soon))).toEqual(["rules"]);
		await expect(openAt(soon, 1)).rejects.toMatchObject({
			code: "ADVENT_NOT_LIVE",
		});
	});

	test("in season: the time until the next door, and the last day", async () => {
		expect(await textAt("2031-12-12T12:00:00.000Z")).toContain(
			"The next door opens in 12 h."
		);
		expect(await textAt("2031-12-25T18:30:00.000Z")).toContain(
			"This is the last door. The calendar ends in 5 h 30 min."
		);
	});

	test("the last door names the keepsake only once it is won", async () => {
		const noon = "2031-12-25T12:00:00.000Z";
		await setPlayed(A, "2031-12-25", HALF_HOUR);
		expect(await textAt(noon, "rules")).toContain("you get a keepsake");
		expect(await textAt(noon, "doors")).not.toContain("Keepsake");
		const done = await openAt(noon);
		expect(done.message).toContain("You missed no day, so you also got ");
		expect(await textAt(noon, "doors")).toContain("Keepsake: ");
		expect((await openAt(noon)).message).toContain("was open already");
		expect(await AdventClaimModel.countDocuments({})).toBe(2);
	});

	test("after the last day: over, when it starts again, and the doors stay", async () => {
		await setPlayed(A, "2031-12-24", HALF_HOUR);
		await openAt("2031-12-24T12:00:00.000Z", 24);
		const after = "2031-12-30T00:00:00.000Z";
		const text = await textAt(after);
		expect(text).toContain("It starts again on 1 December, in 337 d.");
		expect(text).toContain("You opened 1 of 25 doors.");
		expect(ids(await screenAt(after))).toEqual(["missed", "doors"]);
		const missed = await screenAt(after, "missed");
		expect(missed.rows).toHaveLength(24);
		expect(missed.rows.every((row) => row.kind === "info")).toBe(true);
		await expect(openAt(after)).rejects.toMatchObject({ code: "ADVENT_OVER" });
		// The door that is open stays open: it answers, and pays nothing more.
		expect((await openAt(after, 24)).message).toContain("was open already");
	});

	test("without a calendar: one line that says when it starts again", async () => {
		// The day the old one comes down.
		expect(await textAt("2032-01-16T00:00:00.000Z")).toBe(
			"There are no doors right now. It starts again on 1 December, in 320 d."
		);
		await AdventCalendarModel.deleteMany({});
		const spring = "2031-03-01T00:00:00.000Z";
		expect(await textAt(spring)).toContain("on 1 December, in 275 d.");
		await expect(textAt(spring, "doors")).rejects.toMatchObject({
			code: "NOT_FOUND",
		});
		await expect(openAt(spring)).rejects.toMatchObject({
			code: "ADVENT_NOT_FOUND",
		});
		const screen = await read();
		expect(screen.rows).toEqual([]);
		expect(screen.text).toContain("It starts again on 1 December, in ");
		expect(await refusal("open:12")).toBe("404 ADVENT_NOT_FOUND");
	});
});

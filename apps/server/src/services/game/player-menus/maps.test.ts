// The `!maps` menu (titantf/titan#1954): the lists, one map, and rating it by
// the rules of `!rate`.
//
// Run: bun test src/services/game/player-menus/maps.test.ts
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
	GamePresenceModel,
	MapEntryModel,
	MapPlayerStatModel,
	MapRatingModel,
	MapRecordModel,
	NewMapModel,
	ServerStatModel,
} from "@hype/db";
import { PlayerMenuActResponse, PlayerMenuScreen } from "@hype/game-contract";

import type { App } from "../../../app";
import { MAP_DETAIL_CACHE } from "../../maps/detail";
import { MAP_LIST_CACHE } from "../../maps/list";
import { ROTATIONS_CACHE } from "../../servers/rotations";
import { clearCache } from "../../stats/cache";
import { bumpMinuteCount, HOUR_MS, MINUTE_MS } from "../core/rate-windows";
import {
	A,
	B,
	getJson,
	PLAYERS_CHAT_MODELS,
	resetPlayersChat,
} from "../players-chat/testing";
import { setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";

const BADLANDS = "cp_badlands";
const LAKESIDE = "koth_lakeside_final";
const UPWARD = "pl_upward";
const RATE_PAGE = `r:${BADLANDS}`;

let app: App;
let sim: SimServer;

const clearMapCaches = () => {
	for (const key of [MAP_DETAIL_CACHE, MAP_LIST_CACHE, ROTATIONS_CACHE]) {
		clearCache(key);
	}
};

/** Three maps: Lakeside is played most, Badlands has one rating of 4 stars. */
async function seedMaps(): Promise<void> {
	await NewMapModel.insertMany(
		[BADLANDS, LAKESIDE, UPWARD].map((map) => ({ map }))
	);
	await MapEntryModel.insertMany([
		{
			name: BADLANDS,
			rating: { count: 1, distribution: [0, 0, 0, 1, 0], sum: 4 },
		},
		{ name: LAKESIDE },
		{ name: UPWARD },
	]);
	const date = new Date(Date.now() - HOUR_MS);
	await ServerStatModel.insertMany([
		{ bots: 0, date, ip: "10.9.0.1:27015", map: LAKESIDE, players: 20 },
		{ bots: 0, date, ip: "10.9.0.2:27015", map: BADLANDS, players: 10 },
	]);
}

beforeAll(async () => {
	app = await setupGameTests([
		...PLAYERS_CHAT_MODELS,
		"MapEntry",
		"MapPlayerStat",
		"MapRating",
		"MapRecord",
	]);
}, 120_000);

beforeEach(async () => {
	await resetPlayersChat();
	await seedMaps();
	clearMapCaches();
	sim = await createSimServer(app);
	sim.connect(A);
	await sim.flush();
});

const pathOf = (page: string, steamId = A) =>
	`/players/${steamId}/menus/maps?page=${encodeURIComponent(page)}`;

async function read(page = ""): Promise<PlayerMenuScreen> {
	const { body, status } = await getJson(sim, pathOf(page));
	expect(status).toBe(200);
	return PlayerMenuScreen.parse(body);
}

const textsOf = ({ rows }: PlayerMenuScreen) => rows.map((row) => row.text);

const pick = (
	action: string,
	page = RATE_PAGE,
	key: string = crypto.randomUUID()
) =>
	sim.request("POST", "/player-menu", {
		action,
		key,
		menu: "maps",
		page,
		steamId: A,
	});

async function rated(answer: Response): Promise<PlayerMenuActResponse> {
	expect(answer.status).toBe(200);
	return PlayerMenuActResponse.parse(await answer.json());
}

async function errorOf(answer: Response) {
	const body = (await answer.json()) as {
		error: { code: string; message: string };
	};
	return { ...body.error, status: answer.status };
}

/** Recorded play of A on Badlands; 20 minutes are needed to rate it. */
const played = (minutes: number) =>
	MapPlayerStatModel.create({
		mapName: BADLANDS,
		seconds: minutes * 60,
		steamId: A,
	});

const totals = async () =>
	(await MapEntryModel.findOne({ name: BADLANDS }).lean())?.rating;

describe("the lists", () => {
	test("the map being played, then the most played ones", async () => {
		const screen = await read();
		expect(screen).toMatchObject({ page: "", site: "/maps", title: "Maps" });
		expect(textsOf(screen)).toEqual([
			"Now: Upward",
			"Lakeside",
			"Badlands: 4.0",
		]);
		expect(screen.rows.map((row) => row.id)).toEqual([
			`m:${UPWARD}`,
			`m:${LAKESIDE}`,
			`m:${BADLANDS}`,
		]);
	});

	test("follows a map change of the server", async () => {
		sim.mapChange(BADLANDS);
		await sim.heartbeat();
		clearMapCaches();
		const [first, ...others] = textsOf(await read());
		expect(first).toBe("Now: Badlands");
		expect(others).not.toContain("Badlands: 4.0");
	});

	test("a map nobody knows is not shown as the one being played", async () => {
		await NewMapModel.deleteMany({ map: UPWARD });
		await MapEntryModel.deleteMany({ name: UPWARD });
		clearMapCaches();
		expect(textsOf(await read())).toEqual(["Lakeside", "Badlands: 4.0"]);
	});

	test("a search with one hit opens the map", async () => {
		expect(await read("find:lake")).toMatchObject({
			page: `m:${LAKESIDE}`,
			title: "Maps -> Lakeside",
		});
		expect((await read("find:CP_Badlands")).page).toBe(`m:${BADLANDS}`);
	});

	test("maps with the same title are told apart by their file name", async () => {
		await NewMapModel.create({ map: "koth_badlands" });
		clearMapCaches();
		const screen = await read("find:badlands");
		expect(screen.text).toBe('2 maps for "badlands", most played first.');
		expect(textsOf(screen)).toEqual(["cp_badlands: 4.0", "koth_badlands"]);
	});

	test("a search without a hit leads back to all maps", async () => {
		expect(await read("find:nope")).toMatchObject({
			rows: [{ id: "", kind: "page", text: "All maps" }],
			text: 'No map found for "nope".',
		});
		expect((await read("find: ")).title).toBe("Maps");
	});
});

describe("one map", () => {
	test("the rating, the records and what is left to play before rating", async () => {
		const at = new Date();
		await MapRecordModel.insertMany([
			{ at, kind: "fastest-round", mapName: BADLANDS, value: 95 },
			{
				at,
				kind: "most-kills-life",
				mapName: BADLANDS,
				steamId: A,
				value: 23,
			},
		]);
		await played(8);
		const screen = await read(`m:${BADLANDS}`);
		expect(screen).toMatchObject({
			rows: [{ id: RATE_PAGE, off: true, text: "Rate this map" }],
			site: `/maps/${BADLANDS}`,
			title: "Maps -> Badlands",
		});
		expect(screen.text).toStartWith(
			"This map is rated 4.0 by 1 player.\nPlay 12 more minutes on it to rate it."
		);
		expect(screen.text).toContain("Fastest round: 1m 35s\n");
		expect(screen.text).toContain("Most kills in one life: 23 (");
		expect(screen.text).toContain("Control Points, ");
		expect(screen.text).not.toContain(A);
	});

	test("a page that does not exist is not there", async () => {
		const answers = await Promise.all(
			["nope", "m:", "m:cp_nope", "m:../x", "r:cp_nope"].map((page) =>
				getJson(sim, pathOf(page))
			)
		);
		expect(answers.map(({ status }) => status)).toEqual([
			404, 404, 404, 404, 404,
		]);
	});
});

describe("rating", () => {
	test("counts at once and shows on the map's page", async () => {
		await played(20);
		const page = await read(RATE_PAGE);
		expect(page.rows.map(({ id, off }) => [id, off])).toEqual([
			["rate:5", false],
			["rate:4", false],
			["rate:3", false],
			["rate:2", false],
			["rate:1", false],
		]);
		const { message, screen } = await rated(await pick("rate:5"));
		expect(message).toBe("Thanks. Badlands is rated 4.5 by 2 players.");
		expect(screen.page).toBe(`m:${BADLANDS}`);
		expect(screen.text).toStartWith(
			"This map is rated 4.5 by 2 players.\nYou gave it 5 stars."
		);
		expect(textsOf(screen)).toEqual(["Change your rating"]);
	});

	test("the same rating twice counts once, another one replaces it", async () => {
		await played(20);
		const key = crypto.randomUUID();
		await rated(await pick("rate:5", RATE_PAGE, key));
		await rated(await pick("rate:5", RATE_PAGE, key));
		await rated(await pick("rate:5"));
		expect(await totals()).toMatchObject({ count: 2, sum: 9 });

		await rated(await pick("rate:1"));
		expect(await totals()).toMatchObject({
			count: 2,
			distribution: [1, 0, 0, 1, 0],
			sum: 5,
		});
		expect(await MapRatingModel.countDocuments({ steamId: A })).toBe(1);
	});

	test("not before 20 minutes on the map", async () => {
		await played(10);
		expect((await read(RATE_PAGE)).rows.every((row) => row.off)).toBe(true);
		expect(await errorOf(await pick("rate:5"))).toMatchObject({
			message: "Play 10 more minutes on Badlands to rate it.",
			status: 403,
		});
		expect(await totals()).toMatchObject({ count: 1, sum: 4 });
	});

	test("shares the limit per minute with !rate", async () => {
		await played(20);
		// The next minute too, in case it starts during the test.
		const now = Date.now();
		await Promise.all(
			[now, now + MINUTE_MS].map((at) =>
				bumpMinuteCount(`p:${A}:maps.rate`, new Date(at), { amount: 6 })
			)
		);
		expect(await errorOf(await pick("rate:5"))).toMatchObject({
			code: "RATE_LIMITED",
			status: 429,
		});
		expect(await totals()).toMatchObject({ count: 1, sum: 4 });
	});

	test("not for a player who is on a community server now", async () => {
		await played(20);
		const community = await createSimServer(app, { trust: "community" });
		const startedAt = new Date(Date.now() + MINUTE_MS);
		await GamePresenceModel.create({
			installId: community.installId,
			lastSeenAt: startedAt,
			serverId: community.serverId,
			sessionId: community.eventId(1),
			startedAt,
			steamId: A,
		});
		expect((await pick("rate:5")).status).toBe(403);
		expect(await MapRatingModel.countDocuments()).toBe(0);
	});

	test("a made-up pick does nothing", async () => {
		await played(20);
		const answers = await Promise.all([
			pick("rate:0"),
			pick("rate:6"),
			pick("rate:55"),
			pick("rate:5", ""),
			pick("rate:5", "r:cp_nope"),
		]);
		expect(answers.map(({ status }) => status)).toEqual([
			404, 404, 404, 404, 404,
		]);
		expect(await MapRatingModel.countDocuments()).toBe(0);
	});
});

test("only for a player on the server", async () => {
	sim.connect(B);
	await sim.flush();
	const other = await createSimServer(app);
	expect((await getJson(other, pathOf("", B))).status).toBe(403);
	expect((await getJson(sim, pathOf("", B))).status).toBe(200);
	const answer = await other.request("POST", "/player-menu", {
		action: "rate:5",
		key: crypto.randomUUID(),
		menu: "maps",
		page: RATE_PAGE,
		steamId: B,
	});
	expect(answer.status).toBe(403);
});

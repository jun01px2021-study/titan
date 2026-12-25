// GET /api/maps/rows (titantf/titan#2007): the rows above the map list. Every
// row is the start of the list in the sort of its name, counts every version
// of a map, and is left out when it has too few maps.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";

import {
	type MapDetail,
	type MapList,
	type MapRow,
	type MapRows,
	mapRowsSchema,
} from "@hype/contracts/maps";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.CLIENT_IP_HEADER = "x-real-ip";

const {
	MapDayModel,
	MapEntryModel,
	MapPoolModel,
	MapPoolVersionModel,
	mongoose,
	NewMapModel,
	ServerStatModel,
} = await import("@hype/db");
const { createApp } = await import("../app");
const { clearCache } = await import("../services/stats/cache");
const { MAP_LIST_CACHE } = await import("../services/maps/list");
const { MAP_DETAIL_CACHE } = await import("../services/maps/detail");
const { memoryRateLimits } = await import("../lib/http");

const app = createApp();
const DAY_MS = 86_400_000;
const SLOT_SECONDS = 300;
const now = Date.now();
let ipSeq = 0;

async function read<T>(path: string): Promise<T> {
	ipSeq += 1;
	const res = await app.request(path, {
		headers: { "x-real-ip": `198.51.100.${ipSeq % 250}` },
	});
	expect(res.status).toBe(200);
	return (await res.json()) as T;
}

const names = (items: { name: string }[] | undefined) =>
	items?.map(({ name }) => name);
const rowOf = (body: MapRows, row: MapRow) =>
	body.rows.find((r) => r.row === row)?.items;

const stars = (count: number, average: number) => ({
	count,
	distribution: [0, 0, 0, count, 0],
	sum: count * average,
});
const sample = (map: string, players: number, daysAgo: number, bots = 0) => ({
	bots,
	date: new Date(now - daysAgo * DAY_MS - 60_000),
	ip: "10.0.0.1:27015",
	map,
	players,
});

beforeAll(async () => {
	await resetTestDatabase();
}, 60_000);

beforeEach(() => {
	clearCache(MAP_LIST_CACHE);
	clearCache(MAP_DETAIL_CACHE);
	memoryRateLimits.clear();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

test("an empty database has no rows, and no start of the count", async () => {
	expect(await read<MapRows>("/api/maps/rows")).toEqual({
		recorded: [],
		rows: [],
	});
});

describe("with maps", () => {
	beforeAll(async () => {
		await NewMapModel.insertMany([
			{ addedAt: new Date("2026-01-01T00:00:00Z"), map: "cp_alpha_b1" },
			{ addedAt: new Date("2026-02-01T00:00:00Z"), map: "cp_bravo" },
			{ addedAt: new Date("2026-03-01T00:00:00Z"), map: "koth_charlie" },
			{ addedAt: new Date("2026-04-01T00:00:00Z"), map: "koth_delta" },
		]);
		const recorded = new Date("2026-05-01T00:00:00Z");
		await MapEntryModel.insertMany([
			{ addedAt: recorded, name: "cp_alpha_b1", rating: stars(15, 5) },
			{ addedAt: recorded, name: "cp_alpha_b2", rating: stars(15, 4) },
			{ addedAt: recorded, name: "cp_bravo", rating: stars(40, 4) },
			{ addedAt: recorded, name: "koth_charlie", rating: stars(25, 3) },
			// Five stars, but too few of them to rank.
			{ addedAt: recorded, name: "koth_delta", rating: stars(3, 5) },
		]);
		// The first servers' days: only play counts, not the event rows.
		await MapDayModel.insertMany([
			{
				day: "2021-09-05",
				mapName: "koth_delta",
				peakPlayers: 20,
				sampleSeconds: 90_000,
			},
			{ day: "2025-03-15", mapName: "cp_bravo", sampleSeconds: 500 },
			{ day: "2026-12-01", kills: 4, mapName: "cp_alpha_b2" },
		]);
		await ServerStatModel.insertMany([
			sample("cp_alpha_b2", 10, 0, 2),
			sample("cp_alpha_b1", 4, 1),
			sample("cp_bravo", 9, 2),
			sample("koth_charlie", 1, 3),
			// Not this week.
			sample("koth_charlie", 24, 10),
			// The network-wide row is no map.
			{ ...sample("-", 40, 0), ip: "all" },
		]);
		// cp_alpha_b2 replaced b1 in the pool's second version.
		const [pool] = await MapPoolModel.create([
			{ maps: [{ group: "", map: "cp_alpha_b2" }], name: "CP", revision: 2 },
		]);
		await MapPoolVersionModel.insertMany([
			{
				createdAt: new Date("2026-04-10T00:00:00Z"),
				maps: [{ group: "", map: "cp_alpha_b1" }],
				name: "CP",
				poolId: pool?._id,
				revision: 1,
			},
			{
				createdAt: new Date("2026-04-20T00:00:00Z"),
				maps: [{ group: "", map: "cp_alpha_b2" }],
				name: "CP",
				poolId: pool?._id,
				revision: 2,
			},
		]);
	});

	test("each row has its maps in order; a row with too few is left out", async () => {
		const body = await read<MapRows>("/api/maps/rows");
		expect(mapRowsSchema.safeParse(body).success).toBe(true);
		// Nobody plays now, and only one map got a new version.
		expect(body.rows.map(({ row }) => row)).toEqual([
			"week",
			"rating",
			"alltime",
			"newest",
		]);
		expect(names(rowOf(body, "week"))).toEqual([
			"cp_alpha_b2",
			"cp_bravo",
			"koth_charlie",
		]);
		expect(names(rowOf(body, "rating"))).toEqual([
			"cp_alpha_b2",
			"cp_bravo",
			"koth_charlie",
		]);
		expect(names(rowOf(body, "alltime"))).toEqual([
			"koth_delta",
			"koth_charlie",
			"cp_alpha_b2",
			"cp_bravo",
		]);
		// koth_delta was played in 2021 already: it is no new map.
		expect(names(rowOf(body, "newest"))).toEqual([
			"koth_charlie",
			"cp_alpha_b2",
			"cp_bravo",
			"koth_delta",
		]);
	});

	test("a map counts the play, ratings and dates of its versions", async () => {
		const [alpha] = rowOf(await read("/api/maps/rows"), "week") ?? [];
		expect(alpha).toMatchObject({
			addedAt: "2026-01-01T00:00:00.000Z",
			allTimeSeconds: 12 * SLOT_SECONDS,
			last30: { peakPlayers: 8, secondsPlayed: 12 * SLOT_SECONDS },
			name: "cp_alpha_b2",
			rating: { average: 4.5, count: 30 },
			updatedAt: "2026-04-20T00:00:00.000Z",
			weekSeconds: 12 * SLOT_SECONDS,
		});
	});

	test("says since when play counts, with the break in between", async () => {
		const { recorded } = await read<MapRows>("/api/maps/rows");
		expect(recorded).toEqual([
			{ from: "2021-09-05", to: "2025-03-15" },
			{
				from: new Date(now - 10 * DAY_MS - 60_000).toISOString().slice(0, 10),
				to: null,
			},
		]);
	});

	test("the list in a row's sort starts with the row", async () => {
		const { rows } = await read<MapRows>("/api/maps/rows");
		const lists = await Promise.all(
			rows.map(({ row }) => read<MapList>(`/api/maps?sort=${row}`))
		);
		for (const [at, { items }] of rows.entries()) {
			expect(names(lists[at]?.items.slice(0, items.length))).toEqual(
				names(items)
			);
		}
	});

	test("one mode has its own rows", async () => {
		// Two koth maps are too few for any row.
		const koth = await read<MapRows>("/api/maps/rows?mode=koth");
		expect(koth.rows).toEqual([]);
		const res = await app.request("/api/maps/rows?mode=nope");
		expect(res.status).toBe(400);
	});

	test("the map page has the same all-time play", async () => {
		const page = await read<MapDetail>("/api/maps/koth_delta");
		expect(page.allTime).toMatchObject({
			peakPlayers: 20,
			secondsPlayed: 90_000,
		});
		expect(page.addedAt).toBe("2021-09-05T00:00:00.000Z");
	});
});

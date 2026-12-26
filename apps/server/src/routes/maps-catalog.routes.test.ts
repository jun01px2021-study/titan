// Which maps the site lists (titantf/titan#1988): every map of the library,
// of a server's map pool and of the server records, played or not, each once
// with its versions (#424), and the one our servers play first.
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
	mapDetailSchema,
	mapListSchema,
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
	GameServerModel,
	MapEntryModel,
	MapPoolModel,
	MapPoolServerModel,
	mongoose,
	NewMapModel,
	ServerStatModel,
} = await import("@hype/db");
const { createApp } = await import("../app");
const { clearCache } = await import("../services/stats/cache");
const { MAP_LIST_CACHE } = await import("../services/maps/list");
const { MAP_DETAIL_CACHE } = await import("../services/maps/detail");
const { ROTATIONS_CACHE } = await import("../services/servers/rotations");
const { memoryRateLimits } = await import("../lib/http");

const app = createApp();
let ipSeq = 0;

async function read<T>(path: string): Promise<T> {
	ipSeq += 1;
	const res = await app.request(path, {
		headers: { "x-real-ip": `198.51.100.${ipSeq % 250}` },
	});
	expect(res.status).toBe(200);
	return (await res.json()) as T;
}
const list = (query = "") => read<MapList>(`/api/maps?limit=48${query}`);
const names = ({ items }: MapList) => items.map(({ name }) => name);

beforeAll(async () => {
	await resetTestDatabase();
	await NewMapModel.insertMany([
		{
			addedAt: new Date("2026-06-01T00:00:00Z"),
			map: "mvm_swirl_rc1",
			thumbnailUrl: "https://media.example/swirl.jpg",
		},
		{
			addedAt: new Date("2026-05-01T00:00:00Z"),
			map: "mvm_swirl_b4",
			thumbnailUrl: "",
		},
		{
			addedAt: new Date("2026-05-01T00:00:00Z"),
			map: "koth_viaduct",
			thumbnailUrl: "",
		},
	]);
	await MapEntryModel.insertMany([
		{
			name: "mvm_swirl_rc1",
			rating: { count: 2, distribution: [0, 0, 0, 1, 1], sum: 9 },
		},
		{ name: "mvm_swirl_b2" },
	]);
	await ServerStatModel.insertMany([
		{
			bots: 0,
			date: new Date("2026-06-02T00:00:00Z"),
			ip: "10.0.0.1:27015",
			map: "mvm_swirl_rc1",
			players: 12,
		},
	]);
	const server = await GameServerModel.create({
		address: "10.0.0.1:27015",
		enabled: true,
	});
	const [played] = await MapPoolModel.create([
		{
			maps: [
				{ group: "Mann vs. Machine", map: "mvm_swirl_rc7" },
				{ group: "Mann vs. Machine", map: "mvm_swirl_event_rc8a" },
				{ group: "Mann vs. Machine", map: "mvm_ma_ep7_3_v3" },
				{ group: "Mann vs. Machine", map: "mvm_switched_off", off: true },
			],
			name: "MvM",
		},
		{ maps: [{ group: "", map: "cp_waiting_b1" }], name: "Later" },
	]);
	await MapPoolServerModel.create({
		poolId: played?._id,
		readPoolId: played?._id,
		serverId: server._id,
	});
}, 60_000);

beforeEach(() => {
	clearCache(MAP_LIST_CACHE);
	clearCache(MAP_DETAIL_CACHE);
	clearCache(ROTATIONS_CACHE);
	memoryRateLimits.clear();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

describe("GET /api/maps", () => {
	test("lists the maps of the pools too, once per map", async () => {
		const body = await list("&sort=name");
		expect(mapListSchema.safeParse(body).success).toBe(true);
		expect(names(body)).toEqual([
			"mvm_swirl_rc7",
			"mvm_swirl_event_rc8a",
			"koth_viaduct",
			"cp_waiting_b1",
		]);
		expect(body.total).toBe(4);
		expect(body.modes.find(({ mode }) => mode === "mvm")?.count).toBe(2);
	});

	test("a search leads to the version our servers play; older ones are old", async () => {
		const { items } = await list("&q=swirl");
		expect(items.map(({ title }) => title)).toEqual(["Swirl", "Swirl Event"]);
		const [swirl, event] = items;
		expect(swirl?.versions).toEqual([
			{ name: "mvm_swirl_rc7", state: "current", version: "rc7" },
			{ name: "mvm_swirl_rc1", state: "old", version: "rc1" },
			{ name: "mvm_swirl_b4", state: "old", version: "b4" },
			{ name: "mvm_swirl_b2", state: "old", version: "b2" },
		]);
		expect(swirl).toMatchObject({
			// Since its first version came; the play and ratings of every version.
			addedAt: "2026-05-01T00:00:00.000Z",
			allTimeSeconds: 12 * 300,
			// The picture of rc1, until rc7 has its own.
			cover: { url: "https://media.example/swirl.jpg" },
			mode: "mvm",
			rating: { average: 4.5, count: 2 },
			rotationServers: 1,
			// Nothing says when rc7 came.
			updatedAt: null,
		});
		expect(event).toMatchObject({ rotationServers: 1, versions: [] });
	});

	test("the name of an old version finds the map", async () => {
		expect(names(await list("&q=mvm_swirl_b2"))).toEqual(["mvm_swirl_rc7"]);
	});

	test("pages go on after a map that is only in a pool", async () => {
		const seen: string[] = [];
		let cursor = "";
		do {
			// biome-ignore lint/performance/noAwaitInLoops: each page needs the last
			const body = await read<MapList>(
				`/api/maps?limit=1&sort=name${cursor && `&cursor=${encodeURIComponent(cursor)}`}`
			);
			seen.push(...names(body));
			cursor = body.nextCursor ?? "";
		} while (cursor && seen.length < 10);
		expect(seen).toEqual([
			"mvm_swirl_rc7",
			"mvm_swirl_event_rc8a",
			"koth_viaduct",
			"cp_waiting_b1",
		]);
	});
});

describe("GET /api/maps/:name", () => {
	test("a map only in a pool has its page, with every version", async () => {
		const body = await read<MapDetail>("/api/maps/mvm_swirl_rc7");
		expect(mapDetailSchema.safeParse(body).success).toBe(true);
		expect(body).toMatchObject({ mode: "mvm", title: "Swirl" });
		expect(body.versions.map(({ name }) => name)).toEqual([
			"mvm_swirl_rc7",
			"mvm_swirl_rc1",
			"mvm_swirl_b4",
			"mvm_swirl_b2",
		]);
		expect(body.versions[0]).toMatchObject({
			rating: { average: 0, count: 0 },
			rotationServers: 1,
			secondsPlayed: 0,
			state: "current",
		});
	});

	test("an old version keeps its page, its rating and its play time", async () => {
		const body = await read<MapDetail>("/api/maps/mvm_swirl_rc1");
		expect(body.rating).toMatchObject({ average: 4.5, count: 2 });
		const own = body.versions.find(({ name }) => name === "mvm_swirl_rc1");
		expect(own).toMatchObject({
			rating: { average: 4.5, count: 2 },
			rotationServers: 0,
			state: "old",
		});
		expect(own?.secondsPlayed).toBeGreaterThan(0);
	});
});

describe("GET /api/seo/sitemap/maps", () => {
	test("has every map with something to say, also one only in a pool", async () => {
		// An hour of play; the other maps have no play, rating or text (noindex).
		await ServerStatModel.create({
			bots: 0,
			date: new Date("2026-06-03T00:00:00Z"),
			ip: "10.0.0.1:27015",
			map: "mvm_swirl_event_rc8a",
			players: 12,
		});
		await MapEntryModel.updateOne(
			{ name: "mvm_swirl_b2" },
			{ description: "The first version." }
		);
		const { items } = await read<{ items: { id: string }[] }>(
			"/api/seo/sitemap/maps?page=1"
		);
		expect(items.map(({ id }) => id).sort()).toEqual([
			"mvm_swirl_b2",
			"mvm_swirl_event_rc8a",
			"mvm_swirl_rc1",
		]);
	});
});

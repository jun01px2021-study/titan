// Multi-Mod map pools (titantf/titan#1511): categories, options and notes come
// back as saved, an editor that does not know them wipes nothing, and a
// rotation pool stays what it was. Rotations: ./map-pools.test.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { HELD_MAPS } from "@hype/contracts/held-maps";
import type { MapPool, MapPoolList } from "@hype/contracts/staff-map-pools";

import {
	buildApp,
	connect,
	db,
	disconnect,
	freshData,
	logMessages,
	send,
} from "./maps-commands.testing";

const { MapPoolModel, MapPoolVersionModel } = db;
const admin = buildApp("admin");
const BASE = "/admin/map-pools";

beforeAll(connect, 60_000);
beforeEach(freshData);
afterAll(disconnect);

const INVOTE = [{ key: "maps_invote", value: "2" }];
const category = (name: string, more: object = {}) => ({
	name,
	note: "",
	off: false,
	options: INVOTE,
	...more,
});
const entry = (map: string, group = "", more: object = {}) => ({
	group,
	map,
	note: "",
	off: false,
	offMissions: [] as string[],
	options: [] as { key: string; value: string }[],
	...more,
});
const bare = (map: string, group = "") => ({ group, map, offMissions: [] });

const CONTENT = {
	categories: [category("Payload"), category("Roleplay", { off: true })],
	maps: [
		entry("pl_upward", "Payload", {
			options: [{ key: "weight", value: "3" }],
		}),
		entry("pl_old", "Payload", { note: "it crashes", off: true }),
		entry("rp_a", "Roleplay"),
		entry("cp_dustbowl"),
	],
	type: "multimod",
};

async function created(body: object) {
	const res = await send(admin, "POST", BASE, { name: "Hub", ...body });
	expect(res.status).toBe(201);
	return (await res.json()) as MapPool;
}
const patch = (pool: MapPool, body: object) =>
	send(admin, "PATCH", `${BASE}/${pool.id}`, {
		revision: pool.revision,
		...body,
	});
async function saved(pool: MapPool, body: object) {
	const res = await patch(pool, body);
	expect(res.status).toBe(200);
	return (await res.json()) as MapPool;
}
const lastLog = async () => (await logMessages()).at(-1) ?? "";

describe("a Multi-Mod pool", () => {
	test("comes back as saved, in the list with its type", async () => {
		const pool = await created(CONTENT);
		expect(pool).toMatchObject({ ...CONTENT, mapCount: 4, revision: 1 });
		const list = (await (await send(admin, "GET", BASE)).json()) as MapPoolList;
		const { categories: _categories, maps: _maps, ...summary } = pool;
		expect(list.items).toEqual([summary]);
	});

	test("without categories it gets one for each group", async () => {
		const pool = await created({
			maps: [bare("pl_a", "Payload"), bare("cp_a", "CP")],
			type: "multimod",
		});
		expect(pool.categories?.map(({ name }) => name)).toEqual(["Payload", "CP"]);
	});

	test("an editor that sends only names keeps options, notes and what is off", async () => {
		const pool = await created(CONTENT);
		const next = await saved(pool, {
			maps: [...CONTENT.maps, entry("pl_new", "Payload")].map(
				({ group, map }) => bare(map, group)
			),
		});
		expect(next.maps).toEqual([...CONTENT.maps, entry("pl_new", "Payload")]);
		expect(next.categories).toEqual(pool.categories);
		expect(await lastLog()).toContain("added map pl_new (Payload)");
	});

	test("the log says what changed; the same again is no version", async () => {
		const pool = await created(CONTENT);
		const [payload, roleplay] = CONTENT.categories;
		const body = {
			categories: [
				{ ...roleplay, off: false },
				{ ...payload, options: [] },
			],
			maps: CONTENT.maps.map((row) =>
				row.map === "pl_old" ? { ...row, note: "", off: false } : row
			),
		};
		const next = await saved(pool, body);
		expect(next).toMatchObject({ ...body, revision: 2 });
		const log = await lastLog();
		for (const part of [
			"changed the order of the categories",
			"switched on category Roleplay",
			"changed the options of category Payload",
			"switched on pl_old (Payload)",
			"changed the note of pl_old (Payload)",
		]) {
			expect(log).toContain(part);
		}
		expect((await saved(next, body)).revision).toBe(2);
	});

	test("bad options, categories and notes are a 400", async () => {
		const { categories, maps } = CONTENT;
		for (const body of [
			{ categories: [...categories, category("payload")], maps },
			{ categories: [category("a/b")], maps: [] },
			{ categories: [], maps },
			{
				categories: [
					category("A", { options: [{ key: "maps_invote", value: "x" }] }),
				],
			},
			{ categories: [category("A", { note: '"x" {}' })] },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential sweep
			const res = await send(admin, "POST", BASE, {
				name: "Bad",
				type: "multimod",
				...body,
			});
			expect({ body, status: res.status }).toEqual({ body, status: 400 });
		}
		expect(await MapPoolModel.countDocuments({})).toBe(0);
	});

	test("a map on hold can only be in it switched off", async () => {
		const held = { map: "pl_test_held", reason: "it crashes the server" };
		HELD_MAPS.push(held);
		try {
			const pool = await created(CONTENT);
			const withHeld = (off: boolean) => ({
				maps: [...CONTENT.maps, entry("pl_test_held", "Payload", { off })],
			});
			expect((await patch(pool, withHeld(false))).status).toBe(400);
			expect((await saved(pool, withHeld(true))).mapCount).toBe(5);
		} finally {
			HELD_MAPS.splice(HELD_MAPS.indexOf(held), 1);
		}
	});
});

describe("from one kind to the other", () => {
	test("a rotation gets no Multi-Mod field, and refuses them", async () => {
		const pool = await created({ maps: [bare("pl_a", "Payload")] });
		expect(Object.keys(pool)).not.toContain("type");
		expect(pool.maps).toEqual([bare("pl_a", "Payload")]);
		const doc = await MapPoolModel.collection.findOne({});
		expect(Object.keys(doc ?? {}).toSorted()).toEqual([
			"_id",
			"createdAt",
			"description",
			"maps",
			"name",
			"revision",
			"updatedAt",
		]);
		expect(Object.keys(doc?.maps[0] ?? {}).toSorted()).toEqual([
			"group",
			"map",
			"offMissions",
		]);
		const refused = await patch(pool, {
			maps: [entry("pl_a", "Payload", { off: true })],
		});
		expect(refused.status).toBe(400);
	});

	test("to a rotation and back with the versions", async () => {
		const first = await created(CONTENT);
		const rotation = await saved(first, { type: "rotation" });
		expect(rotation.type).toBeUndefined();
		expect(rotation.maps).toEqual([
			bare("pl_upward", "Payload"),
			bare("cp_dustbowl"),
		]);
		expect(await lastLog()).toContain("made it a rotation");

		const restore = async (pool: MapPool, version: number) => {
			const res = await send(admin, "POST", `${BASE}/${pool.id}/restore`, {
				revision: pool.revision,
				version,
			});
			expect(res.status).toBe(200);
			return (await res.json()) as MapPool;
		};
		const back = await restore(rotation, 1);
		expect(back).toMatchObject({ ...CONTENT, revision: 3 });
		const again = await restore(back, 2);
		expect(again.type).toBeUndefined();
		expect(again.maps).toEqual(rotation.maps);
		expect(await MapPoolVersionModel.countDocuments({})).toBe(4);
	});
});

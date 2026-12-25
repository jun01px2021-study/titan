// The job that puts a new map on FastDL, in the lists and on the servers
// (titantf/titan#1489), with FastDL, the private bucket and Steam in memory.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import type { MapAddPlaces, NewMapFile } from "@hype/contracts/staff-map-adds";
import type { MapAddRow } from "@hype/db";

import {
	connect,
	db,
	disconnect,
	freshData,
	logMessages,
	STAFF_ID,
	STAFF_STEAM,
} from "../../../routes/servers/admin/maps-commands.testing";
import { fakeBsp, fakeTargets } from "./fakes.testing";

const { runMapAdds } = await import("./run");
const { addMapPart, createMapAdd, removeMapAdd, retryMapAdd, startMapAdd } =
	await import("./staff");
const { groupFor } = await import("./step-pools");
const { readAnswer } = await import("./step-servers");
const { partsFromEnv, setMapAddTargets } = await import("./targets");
const { updateLive } = await import("../live-state/store");

const {
	GameServerModel,
	MapAddModel,
	MapPoolModel,
	NewMapModel,
	RconCommandModel,
	ServerMissionModel,
} = db;

const MAP = "koth_newmap_b1";
const KEY = `tf/maps/${MAP}.bsp.bz2`;
const ACTOR = { id: String(STAFF_ID), name: "Staff", steamId: STAFF_STEAM };
const NOWHERE: MapAddPlaces = { poolIds: [], serverIds: [], templateIds: [] };
const POP = 'WaveSchedule\n{\n\tWave\n\t{\n\t\tName "a"\n\t}\n}\n';

let fake = fakeTargets();
let alerts: string[] = [];
let serial = 0;

beforeAll(connect, 60_000);
beforeEach(async () => {
	await freshData();
	fake = fakeTargets();
	alerts = [];
	setMapAddTargets(fake.targets);
});
afterAll(disconnect);

const run = (signal = new AbortController().signal) =>
	runMapAdds({
		alert: (kind) => {
			alerts.push(kind);
			return Promise.resolve();
		},
		log: () => undefined,
		signal,
	});

async function server(online: boolean) {
	serial += 1;
	const { _id } = await GameServerModel.create({
		address: `10.9.0.${serial}:27015`,
		region: "SEA",
	});
	if (online) {
		await updateLive(_id, (d) => {
			d.plugin.at = new Date();
			return d;
		});
	}
	return String(_id);
}

/** An upload whose files are all there, started. */
async function upload(
	places: Partial<MapAddPlaces> = {},
	files: Record<string, Uint8Array> = { [`${MAP}.bsp`]: fakeBsp() }
) {
	const list: NewMapFile[] = Object.entries(files).map(([name, bytes]) => ({
		name,
		size: bytes.length,
	}));
	const { id } = await createMapAdd(
		{ ...NOWHERE, ...places, files: list, source: "upload" },
		ACTOR
	);
	for (const [file, bytes] of Object.entries(files)) {
		// biome-ignore lint/performance/noAwaitInLoops: as the page sends them
		await addMapPart({ addId: id, file, part: 0 }, bytes, ACTOR);
	}
	await startMapAdd(id, ACTOR);
	return id;
}

async function rowOf(id: string) {
	const row = await MapAddModel.findById(id).lean<MapAddRow>();
	if (!row) {
		throw new Error("the add is gone");
	}
	return row;
}

describe("a map from files", () => {
	test("goes to FastDL, the map list and the picked pools", async () => {
		const pool = await MapPoolModel.create({
			description: "",
			maps: [{ group: "", map: "koth_viaduct", offMissions: [] }],
			name: "Koth",
		});
		const id = await upload({ poolIds: [String(pool._id)] });
		expect(await run()).toMatchObject({ finished: 1 });

		const row = await rowOf(id);
		expect(row.open).toBe(false);
		expect(row.steps).toMatchObject({
			check: { state: "done" },
			fetch: { state: "done" },
			pools: { message: "Added to 1 pool, from the next map change." },
			record: { state: "done" },
			servers: { state: "skipped" },
			store: { state: "done" },
		});
		// Only the finished file stays, with the SHA-256 it was made from.
		expect([...fake.fastdl]).toEqual([[KEY, row.files[0]?.sha256 ?? "none"]]);
		expect(fake.parts.size).toBe(0);
		expect(await NewMapModel.countDocuments({ map: MAP })).toBe(1);
		const saved = await MapPoolModel.findById(pool._id).lean();
		expect(saved?.maps.map((entry) => entry.map)).toEqual([
			"koth_viaduct",
			MAP,
		]);
		expect((await logMessages())[0]).toContain(`adds map ${MAP}`);
	});

	test("the navigation mesh is there before the map", async () => {
		const nav = new Uint8Array(16);
		const view = new DataView(nav.buffer);
		view.setUint32(0, 0xfe_ed_fa_ce, true);
		view.setUint32(4, 16, true);
		await upload({}, { [`${MAP}.bsp`]: fakeBsp(), [`${MAP}.nav`]: nav });
		await run();
		expect(fake.calls.filter((call) => call.startsWith("copy"))).toEqual([
			`copy tf/maps/${MAP}.nav.bz2`,
			`copy ${KEY}`,
		]);
	});

	// The buckets delete `map-adds/` (after a week) and `staging/map-adds/`
	// (after a day): only temporary files may have such a name.
	test("only temporary files have a name the buckets clean up", async () => {
		const uploaded: string[] = [];
		setMapAddTargets({
			...fake.targets,
			pack(file) {
				uploaded.push(...fake.parts.keys());
				return fake.targets.pack(file);
			},
		});
		const id = await upload();
		await run();
		expect(uploaded).toEqual([`map-adds/${id}/${MAP}.bsp/0`]);
		expect(fake.calls).toEqual([
			`put staging/map-adds/${id}/${MAP}.bsp.bz2 2048`,
			`copy ${KEY}`,
		]);
		expect([...fake.fastdl.keys()]).toEqual([KEY]);
	});

	test("the missions go into the mission pool of the server", async () => {
		const map = "mvm_newmap_b1";
		const serverId = await server(false);
		const id = await upload(
			{ serverIds: [serverId] },
			{
				[`${map}.bsp`]: fakeBsp(),
				[`${map}_adv_night.pop`]: new TextEncoder().encode(POP),
			}
		);
		expect(await run()).toMatchObject({ finished: 1 });
		expect((await rowOf(id)).steps.pools.message).toContain(
			"1 mission switched on"
		);
		expect(
			await ServerMissionModel.findOne({ name: `${map}_adv_night` })
				.select("+popfile")
				.lean()
		).toMatchObject({ map, popfile: POP });
	});

	test("the same file on FastDL is fine, another one is refused", async () => {
		await upload();
		await run();
		const again = await upload();
		await run();
		expect((await rowOf(again)).steps.store).toMatchObject({
			message: "The same file is already on FastDL.",
			state: "done",
		});

		const before = [...fake.fastdl];
		const other = await upload({}, { [`${MAP}.bsp`]: fakeBsp(1) });
		expect(await run()).toMatchObject({ gaveUp: 1 });
		const row = await rowOf(other);
		expect(row.open).toBe(false);
		expect(row.steps.store.state).toBe("failed");
		expect(row.steps.store.message).toContain("another");
		expect(row.steps.record.state).toBe("pending");
		expect([...fake.fastdl]).toEqual(before);
		expect(alerts).toEqual(["map-add-failed"]);
	});

	test("a file that is not a map stops before anything is stored", async () => {
		const id = await upload({}, { [`${MAP}.bsp`]: new Uint8Array(2048) });
		await run();
		expect((await rowOf(id)).steps.check).toMatchObject({ state: "failed" });
		expect(fake.fastdl.size).toBe(0);
	});
});

describe("a map from the Workshop", () => {
	test("is taken from Steam once and stored like an upload", async () => {
		const add = await createMapAdd(
			{ ...NOWHERE, map: MAP, source: "workshop", workshopId: "454118349" },
			ACTOR
		);
		expect(add).toMatchObject({ open: true, title: "New map" });
		expect(await run()).toMatchObject({ finished: 1 });
		expect(fake.fastdl.has(KEY)).toBe(true);
	});

	test("under another name than its file has stops, and stores nothing", async () => {
		const { id } = await createMapAdd(
			{
				...NOWHERE,
				map: "koth_newmap",
				source: "workshop",
				workshopId: "454118349",
			},
			ACTOR
		);
		await run();
		const row = await rowOf(id);
		expect(row.open).toBe(false);
		expect(row.steps.fetch.message).toContain("koth_newmap_b1.bsp");
		expect(fake.fastdl.size).toBe(0);
	});
});

describe("trying again", () => {
	test("a missing setting waits and does not count as a failure", async () => {
		setMapAddTargets({ ...fake.targets, fastdl: () => null });
		const id = await upload();
		expect(await run()).toMatchObject({ open: 1 });
		const row = await rowOf(id);
		expect(row).toMatchObject({ attempts: 0, open: true });
		expect(row.steps.store.state).toBe("waiting");
		expect(row.steps.store.message).toContain("WORKSHOP_FASTDL_BUCKET_URL");

		setMapAddTargets(fake.targets);
		expect(await run()).toMatchObject({ finished: 1 });
	});

	test("gives up after five failures; Retry goes on from there", async () => {
		setMapAddTargets({
			...fake.targets,
			pack: () => {
				throw new Error("no room");
			},
		});
		const id = await upload();
		for (let tries = 1; tries < 5; tries += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: one run after the other
			expect(await run()).toMatchObject({ open: 1 });
		}
		expect(await run()).toMatchObject({ gaveUp: 1 });
		expect(alerts).toEqual(["map-add-failed"]);
		expect(await run()).toMatchObject({ finished: 0, gaveUp: 0, open: 0 });

		setMapAddTargets(fake.targets);
		const add = await retryMapAdd(id, ACTOR);
		expect(add.steps.map((step) => step.state)).toEqual([
			"done",
			"done",
			"pending",
			"pending",
			"pending",
			"pending",
		]);
		expect(await run()).toMatchObject({ finished: 1 });
	});

	test("a run stops writing when staff asked again in the meantime", async () => {
		const id = await upload();
		setMapAddTargets({
			...fake.targets,
			async *pack(file) {
				await MapAddModel.updateOne(
					{ _id: id },
					{ $set: { requestedAt: new Date(Date.now() + 1000) } }
				);
				yield* fake.targets.pack(file);
			},
		});
		expect(await run()).toMatchObject({ superseded: 1 });
		expect(fake.fastdl.size).toBe(0);
		expect((await rowOf(id)).open).toBe(true);
	});

	test("a packed copy the bucket deleted is made again", async () => {
		const { bucket } = fake;
		setMapAddTargets({
			...fake.targets,
			fastdl: () => ({
				...bucket,
				async putParts(key, pieces, meta) {
					await bucket.putParts(key, pieces, meta);
					await bucket.remove(key);
				},
			}),
		});
		const id = await upload();
		expect(await run()).toMatchObject({ open: 1 });
		expect((await rowOf(id)).steps.store.state).toBe("failed");
		expect(fake.fastdl.size).toBe(0);

		setMapAddTargets(fake.targets);
		expect(await run()).toMatchObject({ finished: 1 });
		expect([...fake.fastdl.keys()]).toEqual([KEY]);
	});

	test("a run stops when staff remove the add, and stores nothing", async () => {
		const id = await upload();
		setMapAddTargets({
			...fake.targets,
			async *pack(file) {
				await removeMapAdd(id, ACTOR);
				yield* fake.targets.pack(file);
			},
		});
		expect(await run()).toMatchObject({ superseded: 1 });
		expect(fake.fastdl.size).toBe(0);
		expect(fake.parts.size).toBe(0);
		expect(alerts).toEqual([]);
		expect(await MapAddModel.countDocuments({})).toBe(0);
	});

	test("a run that is out of time leaves the rest to the next one", async () => {
		const id = await upload();
		const stop = new AbortController();
		setMapAddTargets({
			...fake.targets,
			pack(file) {
				stop.abort();
				return fake.targets.pack(file);
			},
		});
		await run(stop.signal);
		expect(await rowOf(id)).toMatchObject({ attempts: 0, open: true });
		expect(fake.fastdl.size).toBe(0);

		setMapAddTargets(fake.targets);
		expect(await run()).toMatchObject({ finished: 1 });
	});
});

describe("the servers", () => {
	test("one that is down gets the map when it is played", async () => {
		const id = await upload({ serverIds: [await server(false)] });
		expect(await run()).toMatchObject({ finished: 1 });
		const row = await rowOf(id);
		expect(row.servers[0]?.state).toBe("offline");
		expect(row.steps.servers.message).toBe("On 0 of 1 server, 1 offline.");
		expect(await RconCommandModel.countDocuments({})).toBe(0);
	});

	test("one that is up is asked until it has the map", async () => {
		const id = await upload({ serverIds: [await server(true)] });
		expect(await run()).toMatchObject({ open: 1 });
		const asked = await RconCommandModel.find({}).lean();
		expect(asked.map((row) => row.command)).toEqual([`sm_fetchmap ${MAP}`]);

		// It just said that it downloads: not asked again yet.
		const first = { _id: asked[0]?._id };
		await RconCommandModel.updateOne(first, {
			$set: { response: `Fetching ${MAP}` },
		});
		await run();
		expect(await RconCommandModel.countDocuments({})).toBe(1);
		expect((await rowOf(id)).steps.servers.message).toBe(
			"On 0 of 1 server, 1 on the way."
		);

		await RconCommandModel.updateOne(first, {
			$set: { createdAt: new Date(Date.now() - 2 * 60_000) },
		});
		await run();
		expect(await RconCommandModel.countDocuments({})).toBe(2);
		await RconCommandModel.updateMany(
			{},
			{ $set: { response: `${MAP} is already on the server` } }
		);
		expect(await run()).toMatchObject({ finished: 1 });
		expect((await rowOf(id)).servers[0]).toMatchObject({
			message: "It has the map.",
			state: "done",
		});
	});

	test("an answer nobody expects is shown to staff", () => {
		expect(readAnswer("Unknown command: sm_fetchmap", 1)).toEqual({
			message:
				"It did not start the download. It said: Unknown command: sm_fetchmap",
			state: "failed",
		});
		expect(readAnswer("", 1).state).toBe("failed");
		expect(readAnswer(`${MAP} is already on the server`, 1).message).toContain(
			"already"
		);
	});
});

describe("partsFromEnv", () => {
	const env = {
		MEDIA_S3_ACCESS_KEY_ID: "key",
		MEDIA_S3_BUCKET: "media",
		MEDIA_S3_ENDPOINT: "https://store.example",
		MEDIA_S3_PENDING_BUCKET: "pending",
		MEDIA_S3_SECRET_ACCESS_KEY: "secret",
	};

	test("needs a bucket of its own, never the public one", () => {
		expect(partsFromEnv(env)).not.toBeNull();
		expect(partsFromEnv({ ...env, MEDIA_S3_PENDING_BUCKET: "" })).toBeNull();
		expect(
			partsFromEnv({ ...env, MEDIA_S3_PENDING_BUCKET: "media" })
		).toBeNull();
	});
});

describe("groupFor", () => {
	const pool = (...entries: [map: string, group: string][]) =>
		entries.map(([map, group]) => ({ group, map, offMissions: [] }));

	test("takes the group that has most maps of the same kind", () => {
		const maps = pool(
			["koth_a", "Koth"],
			["koth_b", "Koth"],
			["koth_c", "New"],
			["pl_a", "Payload"]
		);
		expect(groupFor(maps, "koth_new")).toBe("Koth");
		expect(groupFor(maps, "pl_new")).toBe("Payload");
	});

	test("never leaves a map alone without a group", () => {
		expect(groupFor(pool(["koth_a", "Koth"]), "pl_new")).toBe("Koth");
		expect(groupFor(pool(["koth_a", "Koth"], ["cp_a", ""]), "pl_new")).toBe("");
		expect(groupFor([], "pl_new")).toBe("");
	});
});

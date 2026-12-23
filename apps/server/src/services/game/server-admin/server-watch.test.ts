// Game server watch (#410, #412): the heartbeat's entity slots, uptime and
// last exit reach the live document; a silent server, an unplanned restart
// and a full entity table each open one alert and one staff post; planned
// restarts, map changes and plugin updates never do. No Discord: the post is
// injected.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import {
	GameAlertModel,
	GameServerModel,
	JobRunModel,
	type mongoose,
	ServerLiveModel,
} from "@hype/db";

import type { App } from "../../../app";
import type { PostResult } from "../../discord-feeds/post";
import type { HeartbeatInput } from "../../servers/game";
import { seedLive } from "../../servers/live-state/testing";
import { createSimServer } from "../testing/sim";
import { SERVER_WATCH_JOB, watchServers } from "./server-watch";
import { resetServerAdmin, resultOf, setupServerAdmin } from "./testing";

type Id = mongoose.Types.ObjectId;

const MINUTE = 60_000;
const T0 = new Date("2026-12-22T10:00:00Z").getTime();
const at = (minutes: number) => new Date(T0 + minutes * MINUTE);
const unix = (minutes: number) => at(minutes).getTime() / 1000;
const SETTINGS = { entityPercent: 90, missedHeartbeats: 3 };

let app: App;
let posts: Record<string, unknown>[] = [];
let result: PostResult = "sent";

beforeAll(async () => {
	app = await setupServerAdmin();
}, 120_000);

beforeEach(async () => {
	await resetServerAdmin();
	posts = [];
	result = "sent";
	// The scheduler makes this row before the first run.
	await JobRunModel.create({ name: SERVER_WATCH_JOB });
});

async function server(alias = "HK Hub", extra = {}): Promise<Id> {
	const doc = await GameServerModel.create({
		address: `${alias.replaceAll(" ", "-").toLowerCase()}.test:27015`,
		alias,
		apiKeyHash: `hash-${alias}`,
		...extra,
	});
	return doc._id;
}

/** A heartbeat `minutes` after T0, the process up since `startedAt`. */
const beat = (
	id: Id,
	minutes: number,
	startedAt: number,
	extra: Partial<HeartbeatInput> = {}
) =>
	seedLive(
		id,
		{ map: "pl_upward", uptimeS: (minutes - startedAt) * 60, ...extra },
		at(minutes)
	);

const watch = (minutes: number, upMs = 60 * MINUTE) =>
	watchServers({
		now: at(minutes),
		post: (_key, body) => {
			posts.push(body);
			return Promise.resolve(result);
		},
		settings: SETTINGS,
		upMs,
	});

const openKinds = async (serverId: Id) =>
	(await GameAlertModel.find({ resolvedAt: null, serverId }).lean()).map(
		(row) => row.kind
	);

const posted = () => JSON.stringify(posts);

describe("missed heartbeats", () => {
	test("alerts after 3 in a row, once, and closes at the next heartbeat", async () => {
		const id = await server();
		await beat(id, 0, -600);
		expect(await watch(16)).toMatchObject({ open: 0, servers: 1 });
		expect(await watch(17)).toMatchObject({ open: 1, opened: 1, posted: 1 });
		expect(await openKinds(id)).toEqual(["serverSilent"]);
		expect(posted()).toContain("HK Hub");
		expect(posted()).toContain("no heartbeat since 10:00 UTC");
		expect(await watch(18)).toMatchObject({ open: 1, opened: 0, posted: 0 });
		expect(await watch(200)).toMatchObject({ open: 1, posted: 0 });

		await beat(id, 201, -600);
		expect(await watch(201)).toMatchObject({ closed: 1, open: 0 });
		expect(await openKinds(id)).toEqual([]);
		expect(posts).toHaveLength(1);
	});

	test("at most one post an hour for a server that comes and goes", async () => {
		const id = await server();
		await beat(id, 0, -600);
		await watch(17);
		await beat(id, 20, -600);
		await watch(20);
		expect(await watch(40)).toMatchObject({ opened: 1, posted: 0 });
		expect(await watch(76)).toMatchObject({ posted: 0 });
		expect(await watch(78)).toMatchObject({ posted: 1 });
		expect(posts).toHaveLength(2);
	});

	test("an API that just came back waits for the servers to report", async () => {
		const id = await server();
		await beat(id, 0, -600);
		expect(await watch(30, 5 * MINUTE)).toMatchObject({ open: 0, posted: 0 });
		expect(await watch(32, 7 * MINUTE)).toMatchObject({ open: 1, posted: 1 });
	});

	test("servers found in one run share a message", async () => {
		await beat(await server("HK Hub"), 0, -600);
		await beat(await server("DE MvM"), 0, -600);
		expect(await watch(17)).toMatchObject({ posted: 2 });
		expect(posts).toHaveLength(1);
		expect(posted()).toContain("DE MvM");
	});

	test("dev, suspended, disabled and never-seen servers are not watched", async () => {
		// A dev server may only have a private address.
		const dev = { address: "10.0.0.5:27015", trust: "dev" };
		await beat(await server("Dev", dev), 0, -600);
		await beat(await server("Bad", { suspendedAt: at(0) }), 0, -600);
		await server("New");
		const off = await server("Off");
		await beat(off, 0, -600);
		expect(await watch(17)).toMatchObject({ open: 1, servers: 1 });
		await GameServerModel.updateOne({ _id: off }, { enabled: false });
		expect(await watch(18)).toMatchObject({ closed: 1, open: 0, servers: 0 });
	});

	test("a post Discord refused is tried again after an hour", async () => {
		await beat(await server(), 0, -600);
		result = "failed";
		expect(await watch(17)).toMatchObject({ open: 1, posted: 0 });
		result = "sent";
		expect(await watch(18)).toMatchObject({ posted: 0 });
		expect(await watch(78)).toMatchObject({ posted: 1 });
	});
});

describe("restarts", () => {
	test("a crash alerts once and closes an hour later", async () => {
		const id = await server();
		await beat(id, 0, -600);
		await beat(id, 5, 3, { lastExit: { at: unix(2), clean: false } });
		expect(await watch(5)).toMatchObject({ open: 1, posted: 1 });
		expect(await openKinds(id)).toEqual(["serverCrashed"]);
		expect(posted()).toContain("crashed and started again at 10:03 UTC");
		// The same process keeps reporting the same exit.
		await beat(id, 10, 3, { lastExit: { at: unix(2), clean: false } });
		expect(await watch(10)).toMatchObject({ open: 1, posted: 0 });
		await beat(id, 65, 3, { lastExit: { at: unix(2), clean: false } });
		expect(await watch(65)).toMatchObject({ closed: 1, open: 0 });
		expect(posts).toHaveLength(1);
	});

	test("a second crash is posted again, an hour after the first", async () => {
		const id = await server();
		await beat(id, 0, -600);
		await beat(id, 5, 3, { lastExit: { at: unix(2), clean: false } });
		await watch(5);
		await beat(id, 40, 38, { lastExit: { at: unix(37), clean: false } });
		expect(await watch(40)).toMatchObject({ open: 1, posted: 0 });
		// Still reporting, or the silence would be an alert of its own.
		await beat(id, 65, 38, { lastExit: { at: unix(37), clean: false } });
		expect(await watch(66)).toMatchObject({ posted: 1 });
		expect(await watch(67)).toMatchObject({ posted: 0 });
	});

	test("a machine that died left no exit of its own", async () => {
		const id = await server();
		await beat(id, 0, -600);
		await beat(id, 5, 3, { lastExit: { at: unix(-600), clean: true } });
		expect(await watch(5)).toMatchObject({ open: 1, posted: 1 });
		expect(posted()).toContain("the machine went down");
	});

	test("planned restarts, map changes, plugin updates and hosts that do not say never alert", async () => {
		const id = await server();
		// An older plugin, then the update that adds the uptime.
		await seedLive(id, {}, at(-5));
		await beat(id, 0, -600);
		// Map change: another map, the same process.
		await beat(id, 5, -600, { map: "cp_dustbowl" });
		expect(await watch(5)).toMatchObject({ open: 0 });
		// Planned restart.
		await beat(id, 10, 8, { lastExit: { at: unix(7), clean: true } });
		expect(await watch(10)).toMatchObject({ open: 0 });
		const live = await ServerLiveModel.findOne({ serverId: id }).lean();
		expect(live?.plugin.restart).toMatchObject({
			cause: "planned",
			startedAt: at(8),
		});
		// A host without last-exit.
		await beat(id, 15, 13);
		expect(await watch(15)).toMatchObject({ open: 0 });
		expect(posts).toHaveLength(0);
	});
});

describe("entity limit", () => {
	const entities = (peak: number, count = 600) => ({
		entities: { count, limit: 2048, peak },
	});

	test("alerts at the set share of the limit, by the peak, and closes below it", async () => {
		const id = await server();
		await beat(id, 0, -600, entities(1843));
		expect(await watch(0)).toMatchObject({
			entities: { limit: 2048, peak: 1843, server: "HK Hub" },
			open: 0,
		});
		await beat(id, 5, -600, entities(1844));
		expect(await watch(5)).toMatchObject({ open: 1, posted: 1 });
		expect(await openKinds(id)).toEqual(["entitiesHigh"]);
		expect(posted()).toContain("used 1844 of 2048 entities");
		await beat(id, 10, -600, entities(700));
		expect(await watch(10)).toMatchObject({ closed: 1, open: 0 });
		expect(posts).toHaveLength(1);
	});
});

test("server.heartbeat carries the entity count, uptime and last exit", async () => {
	const sim = await createSimServer(app);
	const row = sim.emit("server.heartbeat", null, {
		entities: { count: 512, limit: 2048, peak: 640 },
		lastExit: { at: 1_766_000_000, clean: true },
		map: "pl_upward",
		uptimeS: 3600,
	});
	const flush = await sim.flush();
	expect(resultOf(sim, flush, row).status).toBe("applied");
	const live = await ServerLiveModel.findOne({ serverId: sim.serverId }).lean();
	expect(live?.plugin.entities).toEqual({ count: 512, limit: 2048, peak: 640 });
	expect(live?.plugin.startedAt).not.toBeNull();
	expect(live?.plugin.restart).toBeNull();
});

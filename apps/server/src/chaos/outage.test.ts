// A database that is slow or gone, against the real API (titantf/titan#1459):
// every caller gets a clear 503 in seconds, never a hanging call and never a
// 500 (lib/read-deadline.ts, lib/error-response.ts). Runs like
// ./failpoints.test.ts: `bun run test:chaos`, CI's "Chaos" job.
//
// The outage is a real one: the only member of the replica set steps down, so
// no primary is there until it may stand for election again. Only for a mongod
// that allows test commands, which the shared dev replica set does not.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHmac, randomUUID } from "node:crypto";

import { MongoClient } from "mongodb";

import { testDatabaseName } from "../testing/db";

const BASE =
	process.env.CHAOS_DATABASE_URL ?? "mongodb://127.0.0.1:27017/?replicaSet=rs0";
const APP = `hype-outage-${process.pid}`;
const DB_NAME = testDatabaseName("outage");
const dbUrl = new URL(BASE);
dbUrl.pathname = `/${DB_NAME}`;
dbUrl.searchParams.set("appName", APP);

// Straight to the one member: it also answers while it is not primary.
const directUrl = new URL(BASE);
directUrl.searchParams.delete("replicaSet");
directUrl.searchParams.set("directConnection", "true");
const direct = new MongoClient(directUrl.toString(), {
	appName: "hype-outage-control",
	serverSelectionTimeoutMS: 5000,
});
const admin = (command: Record<string, unknown>) =>
	direct.db("admin").command(command);

async function testCommandsAvailable(): Promise<boolean> {
	try {
		await direct.connect();
		await admin({ configureFailPoint: "failCommand", mode: "off" });
		return true;
	} catch {
		return false;
	}
}

const available = await testCommandsAvailable();
if (!available) {
	await direct.close().catch(() => undefined);
	if (process.env.HYPE_REQUIRE_FAILPOINTS === "1") {
		throw new Error(`test commands are not available on ${BASE}`);
	}
	console.warn("outage: no enableTestCommands, skipping");
}

async function setup() {
	process.env.DATABASE_URL = dbUrl.toString();
	process.env.JOBS_ENABLED = "false";
	const db = await import("@hype/db");
	await db.mongoose.connect(dbUrl.toString(), {
		appName: APP,
		// As on the live site (@hype/db).
		serverSelectionTimeoutMS: 10_000,
	});
	const { createApp } = await import("../app");
	const { ENV } = await import("../env.server");
	return { app: createApp(), db, ENV };
}

const ctx = available ? await setup() : null;

describe.skipIf(!ctx)("chaos: a slow or missing database", () => {
	if (!ctx) {
		return;
	}
	const { app, db, ENV } = ctx;
	const { mongoose } = db;
	/** No such player: a real read, answered 404 while all is well. */
	const PROFILE = "/api/social/profiles/76561198399999999";
	const MINE = "/api/market/listings/mine";

	/** A session cookie the API has to look up: signed right, never stored. */
	const cookie = () => {
		const token = randomUUID();
		const signature = createHmac("sha256", ENV.BETTER_AUTH_SECRET)
			.update(token)
			.digest("base64");
		return `hype.session_token=${encodeURIComponent(`${token}.${signature}`)}`;
	};

	async function call(path: string, init: RequestInit = {}) {
		const started = performance.now();
		const res = await app.request(path, init);
		const json = (await res.json().catch(() => null)) as {
			error?: { code: string };
		} | null;
		return {
			code: json?.error?.code,
			ms: performance.now() - started,
			retryAfter: res.headers.get("retry-after"),
			status: res.status,
		};
	}

	beforeAll(async () => {
		await Promise.all(
			Object.values(mongoose.models).map((m) => m.createCollection())
		);
	}, 120_000);

	afterAll(async () => {
		await direct.close();
		await mongoose.connection.dropDatabase();
		await mongoose.disconnect();
	}, 60_000);

	test("with the database there, the same calls get their normal answers", async () => {
		expect((await call(PROFILE)).status).toBe(404);
		expect((await call(MINE, { headers: { cookie: cookie() } })).status).toBe(
			401
		);
	}, 30_000);

	test("a read's queries carry a time limit; one that runs out is 503 READ_TIMEOUT", async () => {
		// Fails every command that has a maxTimeMS, and only those.
		const failPoint = { configureFailPoint: "maxTimeAlwaysTimeOut" };
		await admin({ ...failPoint, mode: "alwaysOn" });
		try {
			const read = await call(PROFILE);
			expect(read).toMatchObject({
				code: "READ_TIMEOUT",
				retryAfter: "5",
				status: 503,
			});
			// Work outside a request (jobs) has no limit.
			expect(await db.ProfileModel.findOne({ steamId: "none" })).toBeNull();
		} finally {
			await admin({ ...failPoint, mode: "off" });
		}
	}, 30_000);

	test("a query that is stuck → 503 READ_TIMEOUT after 15 s", async () => {
		await admin({
			configureFailPoint: "failCommand",
			data: {
				appName: APP,
				blockConnection: true,
				blockTimeMS: 20_000,
				failCommands: ["find", "aggregate"],
				namespace: `${DB_NAME}.profiles`,
			},
			mode: "alwaysOn",
		});
		try {
			const read = await call(PROFILE);
			expect(read).toMatchObject({ code: "READ_TIMEOUT", status: 503 });
			expect(read.ms).toBeGreaterThan(14_000);
			expect(read.ms).toBeLessThan(18_000);
		} finally {
			await admin({ configureFailPoint: "failCommand", mode: "off" });
		}
	}, 60_000);

	test("no primary → 503 DATABASE_UNAVAILABLE: reads in 5 s, writes in 10 s, then normal again", async () => {
		// MongoDB reads the first key as the name of the command.
		await admin({
			replSetStepDown: 60,
			force: true,
			secondaryCatchUpPeriodSecs: 0,
		});
		try {
			const [read, mine, write] = await Promise.all([
				call(PROFILE),
				call(MINE, { headers: { cookie: cookie() } }),
				call("/api/market/listings", {
					body: "{}",
					headers: {
						"content-type": "application/json",
						cookie: cookie(),
						"idempotency-key": randomUUID(),
						origin: new URL(ENV.BETTER_AUTH_URL).origin,
					},
					method: "POST",
				}),
			]);
			const down = {
				code: "DATABASE_UNAVAILABLE",
				retryAfter: "1",
				status: 503,
			};
			expect(read).toMatchObject(down);
			expect(mine).toMatchObject(down);
			expect(write).toMatchObject(down);
			expect(read.ms).toBeLessThan(8000);
			expect(mine.ms).toBeLessThan(8000);
			expect(write.ms).toBeLessThan(15_000);
		} finally {
			// The only member may be elected again at once.
			await admin({ replSetFreeze: 0 });
			await mongoose.connection.getClient().db().command({ ping: 1 });
		}
		expect((await call(PROFILE)).status).toBe(404);
	}, 90_000);
});

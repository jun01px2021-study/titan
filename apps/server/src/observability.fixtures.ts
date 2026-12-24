// Shared by the observability suites (observability*.test.ts): the app, its
// captured log events, and signed-in users. It sets the test environment first,
// so a suite loads server modules with `await import`, after this file.
// Test-only; never imported by the app.
import { afterAll, beforeAll } from "bun:test";
import { createHmac } from "node:crypto";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "./testing/db";

const DB_URL = SERVER_TEST_DB_URL;
process.env.DATABASE_URL = DB_URL;
process.env.JOBS_ENABLED = "false";

const {
	IdempotencyRecordModel,
	mongoose,
	ProfileModel,
	ServerLogModel,
	UserModel,
} = await import("@hype/db");
const { initLogger } = await import("evlog");
const { createApp } = await import("./app");
const { auth } = await import("./services");
const { ENV } = await import("./env.server");
const { REDACT_CONFIG } = await import("./lib/logging");

export const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;

type Event = Record<string, unknown> & {
	error?: Record<string, unknown>;
	path?: string;
	requestId?: string;
};
export const events: Event[] = [];
// The app's logger config, plus a drain that captures every wide event.
initLogger({
	drain: (ctx) => {
		events.push(ctx.event as Event);
	},
	env: { service: "hype-server" },
	redact: REDACT_CONFIG,
	silent: true,
});

export const settle = () => new Promise((r) => setTimeout(r, 20));

export async function eventFor(requestId: string): Promise<Event> {
	for (let i = 0; i < 50; i += 1) {
		const found = events.find((e) => e.requestId === requestId);
		if (found) {
			return found;
		}
		// biome-ignore lint/performance/noAwaitInLoops: polling for the drain
		await settle();
	}
	throw new Error(`no wide event for ${requestId}`);
}

interface TestUser {
	cookie: string;
	id: string;
	steamId: string;
}

let seq = 0;
export async function makeUser(role: string): Promise<TestUser> {
	seq += 1;
	const steamId = String(76_561_198_100_000_000n + BigInt(seq));
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `${steamId}@steam.invalid`,
			emailVerified: false,
			name: `${role}-${seq}`,
			role,
		},
		{ method: "admin" }
	);
	await ProfileModel.create({
		name: `${role}-${seq}`,
		steamId,
		userId: new mongoose.Types.ObjectId(user.id),
	});
	const session = await ctx.internalAdapter.createSession(user.id);
	const signature = createHmac("sha256", ENV.BETTER_AUTH_SECRET)
		.update(session.token)
		.digest("base64");
	return {
		cookie: `hype.session_token=${encodeURIComponent(`${session.token}.${signature}`)}`,
		id: user.id,
		steamId,
	};
}

export const call = (
	method: string,
	path: string,
	{
		body,
		headers: extra = {},
		user,
	}: { body?: unknown; headers?: Record<string, string>; user?: TestUser } = {}
) => {
	const headers: Record<string, string> = { origin: ORIGIN, ...extra };
	if (user) {
		headers.cookie = user.cookie;
	}
	if (body !== undefined) {
		headers["content-type"] = "application/json";
	}
	if (method !== "GET" && !("idempotency-key" in headers)) {
		// Staff mutations require one (routes/admin/staff-mutations.test.ts).
		headers["idempotency-key"] = crypto.randomUUID();
	}
	return app.request(path, {
		body: body === undefined ? undefined : JSON.stringify(body),
		headers,
		method,
	});
};

export let member: TestUser;
export let admin: TestUser;
export let root: TestUser;

/** A clean database with one member, one admin and one root per test file. */
export function registerObservabilitySuite(): void {
	beforeAll(async () => {
		await resetTestDatabase();
		// Unique indexes (idempotency keys, profiles) must exist before the tests.
		await Promise.all([
			UserModel.init(),
			ProfileModel.init(),
			ServerLogModel.init(),
			IdempotencyRecordModel.init(),
		]);
		member = await makeUser("user");
		admin = await makeUser("admin");
		root = await makeUser("root");
	}, 60_000);

	afterAll(async () => {
		await clearTestDatabase();
		await mongoose.disconnect();
	});
}

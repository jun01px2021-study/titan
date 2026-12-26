// Age checks through the real app and Better Auth sessions (lib/age-gate.ts,
// routes/core/age.ts): a signed-in player without the 16+ answer, such as an
// account a game server created, reaches only the confirmation; "under 16"
// signs them out and flags the account; every play of a game of chance, every
// chest and every card checkout needs the 18+ answer; Titan Farm, The Climb,
// the Australium Mine and The Old Pond are open to every player from 16 (#1753).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import { clearTestDatabase, resetTestDatabase } from "../testing/db";
import {
	createAuthUser,
	mintSessionCookie,
	type SessionUser,
	sessionUserFactory,
} from "../testing/session-users";
import { loadTestApp } from "../testing/test-app";
import { setAgeChecksForTests } from "./age-checks";

const { app, authEnv } = await loadTestApp();
const { mongoose, SessionModel, UserModel } = await import("@hype/db");
const { setFlag } = await import("../services/core/flags");

const makeUser = sessionUserFactory(authEnv, {
	steamIdBase: 76_561_198_810_000_000n,
});
const OID = "0123456789abcdef01234567";

beforeAll(async () => {
	setAgeChecksForTests(true);
	await resetTestDatabase();
	// Off by default: its routes would answer 404 before they ask who plays.
	await setFlag("mine", true, new mongoose.Types.ObjectId());
	await setFlag("fishing", true, new mongoose.Types.ObjectId());
}, 60_000);

afterAll(async () => {
	setAgeChecksForTests(false);
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

function call(
	cookie: string | null,
	method: string,
	path: string,
	body?: unknown
): Promise<Response> {
	const headers: Record<string, string> = { origin: authEnv.origin };
	if (cookie) {
		headers.cookie = cookie;
	}
	if (method !== "GET") {
		headers["content-type"] = "application/json";
	}
	return Promise.resolve(
		app.request(path, {
			body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
			headers,
			method,
		})
	);
}

const errorCode = async (res: Response) =>
	((await res.json().catch(() => ({}))) as { error?: { code?: string } }).error
		?.code;

const answer = (user: SessionUser, value: string) =>
	call(user.cookie, "POST", "/api/core/age", { answer: value });

async function userWith(bracket: string): Promise<SessionUser> {
	const user = await makeUser("user");
	await UserModel.updateOne(
		{ _id: user.id },
		{ $set: { ageBracket: bracket } }
	);
	return user;
}

const ARCADE_PREFIXES = [
	"/api/arcade/daily/",
	"/api/casino/",
	"/api/coinflip/",
	"/api/fortune/",
	"/api/inventory/chests",
	"/api/pets/breeding",
	"/api/pets/hatch",
];
/** No stake and no draw: open to every player from 16. */
const OPEN_PREFIXES = [
	"/api/farm/",
	"/api/climb/",
	"/api/mine/",
	"/api/fishing/",
	"/api/sleigh/",
];
const CHECKOUTS = ["/api/commerce/checkout", "/api/commerce/exchange/tf2"];

/** Every route of the app (handlers, not middleware) under `prefixes`. */
function routesUnder(prefixes: string[], reads: boolean) {
	const seen = new Set<string>();
	const out: { method: string; path: string }[] = [];
	for (const r of app.routes) {
		const isRead = r.method === "GET";
		if (
			r.method === "ALL" ||
			r.path.includes("*") ||
			isRead !== reads ||
			!prefixes.some((p) => r.path === p || r.path.startsWith(p))
		) {
			continue;
		}
		const path = r.path.replace(/:[A-Za-z]+(\{[^}]*\})?/g, OID);
		const key = `${r.method} ${path}`;
		if (!seen.has(key)) {
			seen.add(key);
			out.push({ method: r.method, path });
		}
	}
	return out;
}

const PLAYS = routesUnder(ARCADE_PREFIXES, false);
const OPEN_PLAYS = routesUnder(OPEN_PREFIXES, false);
const BUYS = routesUnder(CHECKOUTS, false);
const READS = routesUnder(ARCADE_PREFIXES, true);

describe("16+ confirmation", () => {
	test("an account a game server made answers before its first web use", async () => {
		// Created like the game servers create players: no web sign-in, so no
		// age answer. Its first web session is the first visit.
		const steamId = "76561198810009001";
		const id = await createAuthUser(authEnv, {
			name: "from-game",
			role: "user",
			steamId,
		});
		const cookie = await mintSessionCookie(authEnv, id);

		const me = await call(cookie, "GET", "/api/core/me");
		expect(me.status).toBe(200);
		expect(((await me.json()) as { age: unknown }).age).toEqual({
			adultConfirmedAt: null,
			bracket: null,
			confirmedAt: null,
		});
		const viewer = await call(cookie, "GET", "/api/core/viewer");
		expect(viewer.status).toBe(200);
		expect((await call(cookie, "GET", "/api/core/flags")).status).toBe(200);

		for (const [method, path] of [
			["GET", "/api/core/sessions"],
			["POST", "/api/core/sessions/revoke-others"],
			["GET", "/api/inventory/chests"],
			["POST", "/api/casino/safe/try"],
		] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			const res = await call(cookie, method, path);
			expect(`${method} ${path} ${res.status} ${await errorCode(res)}`).toBe(
				`${method} ${path} 403 AGE_CONFIRMATION_REQUIRED`
			);
		}

		const res = await call(cookie, "POST", "/api/core/age", {
			answer: "16plus",
		});
		expect(res.status).toBe(200);
		const body = (await res.json()) as {
			age: { bracket: string; confirmedAt: string | null };
			signedOut: boolean;
		};
		expect(body.signedOut).toBe(false);
		expect(body.age.bracket).toBe("16plus");
		expect(body.age.confirmedAt).not.toBeNull();
		const row = await UserModel.findById(id).lean<{
			ageBracket?: string;
			ageConfirmedAt?: Date;
		}>();
		expect(row?.ageBracket).toBe("16plus");
		expect(row?.ageConfirmedAt).toBeInstanceOf(Date);

		expect((await call(cookie, "GET", "/api/core/sessions")).status).toBe(200);
	});

	test("the signed out are not asked: their routes answer as before", async () => {
		const res = await call(null, "GET", "/api/core/sessions");
		expect(res.status).toBe(401);
		const answered = await call(null, "POST", "/api/core/age", {
			answer: "16plus",
		});
		expect(answered.status).toBe(401);
	});

	test("under 16 signs out everywhere, flags the account and deletes nothing", async () => {
		const user = await makeUser("user");
		const second = await mintSessionCookie(authEnv, user.id);

		const res = await answer(user, "under16");
		expect(res.status).toBe(200);
		const body = (await res.json()) as {
			age: { bracket: string };
			signedOut: boolean;
		};
		expect(body).toMatchObject({
			age: { bracket: "under16" },
			signedOut: true,
		});

		expect(await SessionModel.countDocuments({ userId: user.id })).toBe(0);
		for (const cookie of [user.cookie, second]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			expect((await call(cookie, "GET", "/api/core/sessions")).status).toBe(
				401
			);
		}
		const row = await UserModel.findById(user.id).lean<{
			ageBracket?: string;
			ageRestrictedAt?: Date;
		}>();
		expect(row?.ageBracket).toBe("under16");
		expect(row?.ageRestrictedAt).toBeInstanceOf(Date);

		// Signing in again: still refused, and the answer cannot be changed.
		const again = await mintSessionCookie(authEnv, user.id);
		const refused = await call(again, "GET", "/api/core/sessions");
		expect(refused.status).toBe(403);
		expect(await errorCode(refused)).toBe("AGE_CONFIRMATION_REQUIRED");
		const me = (await (await call(again, "GET", "/api/core/me")).json()) as {
			age: { bracket: string };
		};
		expect(me.age.bracket).toBe("under16");
		const changed = await call(again, "POST", "/api/core/age", {
			answer: "16plus",
		});
		expect(changed.status).toBe(409);
		expect(await errorCode(changed)).toBe("AGE_ANSWER_FINAL");
	});

	test("answers move one way: 16+, then under or over 18, and stay", async () => {
		const minor = await userWith("16plus");
		const under = await answer(minor, "under18");
		expect(under.status).toBe(200);
		expect(
			((await under.json()) as { age: { bracket: string } }).age.bracket
		).toBe("under18");
		const late = await answer(minor, "18plus");
		expect(late.status).toBe(409);
		expect(await errorCode(late)).toBe("AGE_ANSWER_FINAL");

		const adult = await userWith("16plus");
		const over = await answer(adult, "18plus");
		expect(over.status).toBe(200);
		const { age } = (await over.json()) as { age: Record<string, unknown> };
		expect(age.bracket).toBe("18plus");
		expect(age.adultConfirmedAt).not.toBeNull();
		expect((await answer(adult, "under18")).status).toBe(409);
		// The same answer again is a no-op.
		expect((await answer(adult, "18plus")).status).toBe(200);

		const bad = await answer(adult, "maybe");
		expect(bad.status).toBe(400);
	});
});

describe("18+ gate", () => {
	test("covers every play of a game of chance, chest and card checkout", () => {
		const keys = PLAYS.map((r) => `${r.method} ${r.path}`);
		expect(keys).toContain("POST /api/casino/safe/try");
		expect(keys).toContain("POST /api/inventory/chests/jobs");
		expect(keys).toContain("POST /api/inventory/chests/open");
		expect(keys).toContain("POST /api/pets/breeding");
		expect(keys).toContain(`POST /api/pets/breeding/${OID}/hatch`);
		expect(keys).toContain("POST /api/pets/hatch");
		expect(keys).toContain("POST /api/pets/hatch/jobs");
		for (const prefix of ARCADE_PREFIXES) {
			expect(PLAYS.some((r) => r.path.startsWith(prefix))).toBe(true);
		}
		expect(BUYS.map((r) => `${r.method} ${r.path}`)).toEqual([
			"POST /api/commerce/checkout",
			"POST /api/commerce/exchange/tf2",
		]);
	});

	test("refuses 16+ and under-18 players on each of them", async () => {
		const players = [await userWith("16plus"), await userWith("under18")];
		const wrong: string[] = [];
		for (const user of players) {
			for (const { method, path } of [...PLAYS, ...BUYS]) {
				// biome-ignore lint/performance/noAwaitInLoops: one request at a time
				const res = await call(user.cookie, method, path);
				const code = await errorCode(res);
				if (res.status !== 403 || code !== "ADULT_CONFIRMATION_REQUIRED") {
					wrong.push(`${method} ${path} ${res.status} ${code}`);
				}
			}
		}
		expect(wrong).toEqual([]);
	});

	test("refuses the signed out with 401", async () => {
		const wrong: string[] = [];
		for (const { method, path } of [...PLAYS, ...BUYS]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			const res = await call(null, method, path);
			if (res.status !== 401) {
				wrong.push(`${method} ${path} ${res.status}`);
			}
		}
		expect(wrong).toEqual([]);
	});

	test("lets an 18+ player through to the route itself", async () => {
		const adult = await userWith("18plus");
		const blocked: string[] = [];
		for (const { method, path } of [...PLAYS, ...BUYS]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			const res = await call(adult.cookie, method, path);
			const code = await errorCode(res);
			if (
				code === "ADULT_CONFIRMATION_REQUIRED" ||
				code === "AGE_CONFIRMATION_REQUIRED"
			) {
				blocked.push(`${method} ${path}`);
			}
		}
		expect(blocked).toEqual([]);
	});

	test("the games without a stake are open with either answer and with none", async () => {
		for (const prefix of OPEN_PREFIXES) {
			expect(OPEN_PLAYS.some((r) => r.path.startsWith(prefix))).toBe(true);
		}
		const wrong: string[] = [];
		for (const bracket of ["16plus", "under18", "18plus"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			const user = await userWith(bracket);
			for (const { method, path } of OPEN_PLAYS) {
				// biome-ignore lint/performance/noAwaitInLoops: one request at a time
				const res = await call(user.cookie, method, path);
				const code = await errorCode(res);
				if (
					res.status === 401 ||
					code === "ADULT_CONFIRMATION_REQUIRED" ||
					code === "AGE_CONFIRMATION_REQUIRED"
				) {
					wrong.push(`${bracket} ${method} ${path} ${res.status} ${code}`);
				}
			}
		}
		for (const { method, path } of OPEN_PLAYS) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			const res = await call(null, method, path);
			if (res.status !== 401) {
				wrong.push(`signed out ${method} ${path} ${res.status}`);
			}
		}
		expect(wrong).toEqual([]);
	});

	test("reads (lobbies, history, fairness) stay open to under-18 players", async () => {
		const minor = await userWith("under18");
		const blocked: string[] = [];
		for (const { path } of READS) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			const res = await call(minor.cookie, "GET", path);
			if ((await errorCode(res)) === "ADULT_CONFIRMATION_REQUIRED") {
				blocked.push(path);
			}
		}
		expect(blocked).toEqual([]);
	});
});

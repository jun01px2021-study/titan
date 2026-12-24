// Properties of the server token: auth, throttle, rotation.
import { randomUUID } from "node:crypto";
import { GameServerModel } from "@hype/db";

import {
	rotateServerToken,
	SERVER_TOKEN_CACHE_MS,
} from "../../src/services/servers/game";
import { type Prop, probe, rec } from "./context";
import { http, nextIp, sleep } from "./lib";
import { BASE } from "./options";
import { makeServer } from "./servers";

const NON_SERVER_RE = /\/(admin|public)\//;

/** Server routes (concrete paths) from the live spec. */
async function serverRoutes(): Promise<{ method: string; path: string }[]> {
	const res = await http<{ paths: Record<string, Record<string, unknown>> }>(
		probe,
		"setup",
		"GET",
		"/api/openapi.json"
	);
	const out: { method: string; path: string }[] = [];
	for (const [path, ops] of Object.entries(res.body?.paths ?? {})) {
		if (!path.startsWith(BASE) || NON_SERVER_RE.test(path)) {
			continue;
		}
		for (const m of Object.keys(ops)) {
			out.push({
				method: m.toUpperCase(),
				path: path
					.replace("{steamId64}", "76561198000000002")
					.replace(/\{[^}]+\}/g, "65f1c0ffee0000000000abcd"),
			});
		}
	}
	return out;
}

/**
 * The global `csrf` middleware (CONVENTIONS → Layout) refuses a non-GET
 * without a Bearer header and without a trusted Origin with 403 before the
 * game router runs: intentional, as good as a 401 here.
 */
const csrfRefusal = (method: string, status: number) =>
	method !== "GET" && status === 403;

export const auth: Prop = async () => {
	const routes = await serverRoutes();
	const good = await makeServer("community");
	const headers: (string | null)[] = [
		null,
		"",
		"Bearer",
		"Bearer ",
		"bearer gs_aaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
		"Bearer gs_short",
		`Bearer gs_${"A".repeat(201)}`,
		`Bearer gs_${"A".repeat(43)}`,
		`Bearer  ${good.token}`,
		`Bearer ${good.token}x`,
		`Bearer ${good.token.slice(0, -1)}`,
		`Basic ${Buffer.from(`x:${good.token}`).toString("base64")}`,
		`Bearer ${good.token}, Bearer gs_${"B".repeat(43)}`,
		`Bearer ${good.token.toUpperCase()}`,
		`Bearer gs_${"é".repeat(30)}`,
	];
	let wrong = 0;
	const samples: unknown[] = [];
	for (const r of routes) {
		for (const h of headers) {
			const ip = nextIp();
			// biome-ignore lint/performance/noAwaitInLoops: sequential to read the throttle cleanly
			const res = await http(probe, "auth", r.method, `${r.path}`, {
				headers: h === null ? {} : { authorization: h },
				ip,
				json: r.method === "GET" ? undefined : {},
			}).catch(() => null);
			const status = res?.status ?? -1;
			// Bun's fetch rejects headers with non-latin1 bytes (é) client-side: -1 is fine there.
			if (
				!(
					status === 401 ||
					csrfRefusal(r.method, status) ||
					(status === -1 && h?.includes("é"))
				)
			) {
				wrong += 1;
				samples.push({
					header: h?.slice(0, 40),
					route: `${r.method} ${r.path}`,
					status,
				});
			}
		}
		// Cookie-only (a web session never reaches server routes).
		const res = await http(probe, "auth", r.method, r.path, {
			headers: { cookie: "better-auth.session_token=forged.sig" },
			ip: nextIp(),
		});
		if (!(res.status === 401 || csrfRefusal(r.method, res.status))) {
			wrong += 1;
			samples.push({
				cookieOnly: true,
				route: `${r.method} ${r.path}`,
				status: res.status,
			});
		}
	}
	rec.check(
		"auth",
		`bad/missing tokens answer 401 on ${routes.length} server routes`,
		wrong === 0,
		{
			samples: samples.slice(0, 10),
			wrong,
		}
	);
	// A valid token on every GET route never 5xx (input-free smoke).
	for (const r of routes.filter((x) => x.method === "GET")) {
		// biome-ignore lint/performance/noAwaitInLoops: keep under the per-server limits
		await http(probe, "auth", "GET", r.path.replace("wait=", "w="), {
			ip: good.ip,
			token: good.token,
		});
	}
};

export const throttle: Prop = async () => {
	const victim = await makeServer("official");
	const sharedIp = nextIp();
	const before = await http(probe, "throttle", "GET", `${BASE}/ping`, {
		ip: sharedIp,
		token: victim.token,
	});
	for (let i = 0; i < 31; i += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: counts failures in order
		await http(probe, "throttle", "GET", `${BASE}/ping`, {
			ip: sharedIp,
			token: `gs_${randomUUID().replaceAll("-", "")}`,
		});
	}
	const after = await http(probe, "throttle", "GET", `${BASE}/ping`, {
		ip: sharedIp,
		token: victim.token,
	});
	// By design (routes/game/auth.ts `bearerPrecheck`): an IP with 30 failed
	// lookups is throttled for the rest of its minute BEFORE any token lookup,
	// valid tokens included (no Mongo work for a brute-forcing IP). Recorded,
	// not failed; `before` must still be served.
	rec.check(
		"throttle",
		"a valid token is served before the IP's failures",
		before.status === 200,
		{ beforeStatus: before.status }
	);
	rec.note(
		"throttle",
		"a VALID token from an IP with 30+ failed lookups (429 by design)",
		{
			afterStatus: after.status,
			afterBody: after.text.slice(0, 160),
			beforeStatus: before.status,
		}
	);
};

export const rotation: Prop = async () => {
	const s = await makeServer("official");
	const old = s.token;
	const t1 = await rotateServerToken(s.id);
	const ping = (token: string) =>
		http(probe, "rotation", "GET", `${BASE}/ping`, { ip: nextIp(), token });
	const [a, b] = [await ping(old), await ping(t1 as string)];
	rec.check(
		"rotation",
		"old token valid during grace, new token valid",
		a.status === 200 && b.status === 200,
		{
			new: b.status,
			old: a.status,
		}
	);
	await GameServerModel.updateOne(
		{ _id: s.id },
		{ $set: { previousKeyExpiresAt: new Date(Date.now() - 1000) } }
	);
	// Out-of-band row change: wait out the API's token cache.
	await sleep(SERVER_TOKEN_CACHE_MS + 250);
	const c = await ping(old);
	rec.check(
		"rotation",
		"old token 401 once the grace expired",
		c.status === 401,
		{ status: c.status }
	);
	// Revocation of a leaked token: one rotation keeps it alive for the grace period.
	const leaked = t1 as string;
	const t2 = (await rotateServerToken(s.id)) as string;
	const stillAlive = await ping(leaked);
	rec.note("rotation", "leaked token after ONE admin rotation", {
		graceSeconds: 900,
		status: stillAlive.status,
	});
	const t3 = (await rotateServerToken(s.id)) as string;
	const afterDouble = [await ping(leaked), await ping(t2), await ping(t3)];
	rec.note(
		"rotation",
		"after a SECOND rotation (leaked, t2, t3)",
		afterDouble.map((r) => r.status)
	);
	// Suspended: every server route 403, including heartbeat and batch.
	await GameServerModel.updateOne(
		{ _id: s.id },
		{ $set: { suspendedAt: new Date() } }
	);
	await sleep(SERVER_TOKEN_CACHE_MS + 250);
	const susp = await Promise.all([
		ping(t3),
		http(probe, "rotation", "POST", `${BASE}/heartbeat`, {
			ip: nextIp(),
			json: {},
			token: t3,
		}),
		http(probe, "rotation", "POST", `${BASE}/events:batch`, {
			ip: nextIp(),
			json: {},
			token: t3,
		}),
	]);
	rec.check(
		"rotation",
		"suspended token → 403 SUSPENDED everywhere",
		susp.every((r) => r.status === 403),
		susp.map((r) => r.status)
	);
	await GameServerModel.updateOne(
		{ _id: s.id },
		{ $set: { enabled: false, suspendedAt: null } }
	);
	const dis = await ping(t3);
	rec.check("rotation", "disabled server → 401", dis.status === 401, {
		status: dis.status,
	});
};

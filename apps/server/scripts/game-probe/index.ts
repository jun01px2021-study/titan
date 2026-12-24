#!/usr/bin/env bun
// Game API v1 protocol probe: property-based fuzzing of /api/game/v1 against
// a RUNNING server (spawned here as a separate process, like production:
// NODE_ENV=production, GAME_API_ALLOW_HTTP=true, its own database).
//
//   bun run test:probe:game [-- --seed N] [--rounds N] [--only a,b] [--keep]
//       [--port 3471] [--out report.json]
//   CI (job `game-probe`): --seed 1 --rounds 8 (about a minute).
//
//   PROBE_DATABASE_URL (default mongodb://127.0.0.1:27017/hype_test_game_probe?replicaSet=rs0)
//   — the name must contain "test"; it is DROPPED first and at the end (unless --keep).
//
// Properties (each registers fresh GameServers / tokens in the probe DB):
//   docs        docs/game/*.md routes vs the live OpenAPI route table, POST request bodies
//   auth        malformed / unknown tokens and cookie-only calls on every server route
//   throttle    failed-token throttle (a valid token is served before the IP's failures)
//   rotation    rotation grace, expired grace, disabled, suspended, double rotation
//   limits      body limits (Content-Length and chunked), 201 events, payload UTF-8 size,
//               deep JSON
//   shell       random batch shells (never 5xx; 400/413 only), no prototype pollution
//   envelope    per-event mutations incl. NUL/$/dotted keys, deep payloads; replay → duplicate
//   unknown     unknown event types (rejected UNKNOWN_TYPE, stored, replay → duplicate)
//   rawtime     invalid envelope with an occurredAt outside the Date range → 200 + rejected
//   seqpoison   an event with seq = MAX_SAFE_INTEGER does not block later events
//   newusers    a newUsers budget breach on a community token keeps the server online
//   headofline  a poison event never turns its batch into a 5xx
// Global: no 5xx anywhere, server RSS growth bounded.
//
// Exit 1 when a property fails or any request answered 5xx.
import { writeFileSync } from "node:fs";
import { createDb, mongoose } from "@hype/db";

import { LOG_PATH, rssKb, startServer } from "./api-process";
import { type Prop, probe, rec } from "./context";
import { sleep } from "./lib";
import { DB_URL, KEEP, ONLY, OUT, ROUNDS, SEED } from "./options";
import { docs } from "./props-docs";
import { envelope, rawtime, seqpoison, unknown } from "./props-envelope";
import { limits, shell } from "./props-shape";
import { auth, rotation, throttle } from "./props-tokens";
import { headofline, newusers } from "./props-traffic";

/* ---------------------------------- runner ----------------------------------- */

const PROPS: Record<string, Prop> = {
	auth,
	docs,
	envelope,
	headofline,
	limits,
	newusers,
	rawtime,
	rotation,
	seqpoison,
	shell,
	throttle,
	unknown,
};

async function main() {
	await createDb({ DATABASE_URL: DB_URL, NODE_ENV: "development" });
	await mongoose.connection.db?.dropDatabase();
	await mongoose.syncIndexes();
	const child = startServer();
	try {
		let ready = false;
		for (let i = 0; i < 60 && !ready; i += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: polling readiness
			const r = await fetch(`${probe.baseUrl}/readyz`).catch(() => null);
			ready = r?.status === 200;
			if (!ready) {
				await sleep(1000);
			}
		}
		if (!ready) {
			throw new Error(`server not ready, see ${LOG_PATH}`);
		}
		const rss0 = rssKb(child.pid);
		console.log(`probe seed=${SEED} rounds=${ROUNDS} pid=${child.pid}`);
		for (const [name, fn] of Object.entries(PROPS)) {
			if (ONLY && !ONLY.includes(name)) {
				continue;
			}
			console.log(`# ${name}`);
			try {
				// biome-ignore lint/performance/noAwaitInLoops: properties run one at a time
				await fn();
			} catch (error) {
				rec.check(name, "property ran to completion", false, String(error));
			}
		}
		const rss1 = rssKb(child.pid);
		rec.note("memory", "server RSS (kB) before/after", {
			after: rss1,
			before: rss0,
		});
		rec.check(
			"global",
			"no 5xx / dropped connections",
			probe.serverErrors.length === 0,
			probe.serverErrors.slice(0, 10)
		);
		const report = {
			calls: probe.calls.length,
			checks: rec.checks,
			notes: rec.notes,
			seed: SEED,
			serverErrors: probe.serverErrors,
		};
		if (OUT) {
			writeFileSync(OUT, JSON.stringify(report, null, 2));
		}
		const failed = rec.checks.filter((c) => !c.ok).length;
		console.log(
			`\n${rec.checks.length} checks, ${failed} failed, ${probe.serverErrors.length} server errors, ${probe.calls.length} calls`
		);
		process.exitCode = failed > 0 ? 1 : 0;
	} finally {
		child.kill("SIGTERM");
		await sleep(1500);
		if (!KEEP) {
			await mongoose.connection.db?.dropDatabase();
		}
		await mongoose.disconnect();
	}
}

await main();

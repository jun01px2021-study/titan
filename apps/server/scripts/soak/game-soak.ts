// biome-ignore-all lint/complexity/noExcessiveCognitiveComplexity: a probe harness whose phases (setup, gameplay loop, verification) read top to bottom
// biome-ignore-all lint/performance/useTopLevelRegex: report/parse helpers run once per run
// biome-ignore-all lint/complexity/noVoid: fire-and-forget child-process and timer promises
// biome-ignore-all lint/suspicious/noNestedPromises: sequential child-process shutdown chains
// biome-ignore-all lint/suspicious/noUnnecessaryConditions: mismatch tallies are created lazily per area
// Soak / resilience probe of the Game API pipeline (titan-api outbox ->
// POST /events:batch -> exactly-once effects), at fleet scale and with faults.
//
//   cd apps/server
//   bun scripts/soak/game-soak.ts [--servers 24] [--players 32] [--minutes 30]
//        [--speed 1] [--seed N] [--lane faithful|legacy] [--scenario full|none]
//        [--tag name] [--keep]
//
// Topology (all real processes, real HTTP, real MongoDB replica set):
//   harness (this folder: 24 PluginBox models + ground truth + verification)
//     -> HTTP -> API child (`bun src/index.ts`, NODE_ENV=production)
//                  -> TCP mongo-proxy child (latency / partition faults)
//                       -> mongod (rs0)
//
// The database `hype_test_soak_<tag>` is created (all indexes, like a deploy)
// and DROPPED at the end unless --keep. Only the GAME clock can be scaled
// (--speed, shared by both processes, ./clock.ts); request timeouts and the
// server's batch time budget stay real.
//
// Faults (scenario "full", times are fractions of --minutes):
//   lb503      every box gets 503 from the edge for 10% of the run
//   lost       8 boxes lose every response (applied, then timeout) 3.3%
//   dup        8 boxes deliver every request twice concurrently 6.6%
//   kill       SIGKILL of the API while >= 3 batches are in flight, 20 s down
//   slowMongo  +30 ms per Mongo round trip chunk for 10% of the run
//   partition  Mongo unreachable (packets held) for 60 s
//   hang       every request hangs to the 10 s timeout for 6.6%
//   term       SIGTERM (graceful drain) restart of the API
//   reboot     one plugin restarts (new bootId)
//
// Ground truth: every counter delta, purchase and turn-in is tallied when the
// plugin model puts it in its outbox; at the end the database must match it
// EXACTLY (stats, quest / challenge / contract / community progress, playtime,
// XP, gems, lucky coins, credits by ledger reason, purchases, GameEvent rows).

import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { DAY_MS } from "./clock";
import { ensureIndexes, mongoose } from "./env";
import { boxes, heartbeat, registerServers, waitDrained } from "./fleet";
import { buy, flushPlayer, tryTurnIn } from "./gameplay";
import { mark, samplerTimer, startSampler } from "./metrics";
import {
	API_PORT,
	CLOCK_OFFSET_MS,
	DB_NAME,
	DIRECT_URL,
	DRAIN_MS,
	KEEP,
	LANE,
	log,
	MINUTES,
	nowS,
	OUT,
	PLAYERS,
	PROXY_PORT,
	REGION,
	SCENARIO,
	SERVERS,
	SPEED,
	sleepV,
	WINDOW_SECONDS,
} from "./options";
import { bySteam, type P, players } from "./players";
import type { PluginBox } from "./plugin";
import {
	api,
	apiStartMs,
	proxy,
	proxyCtl,
	startApi,
	startProxy,
	stopApi,
} from "./processes";
import { buildReport } from "./report";
import { type Action, scenario } from "./scenario";
import { verify } from "./verify";
import { provision, seedWorld, setWorld, worldRef } from "./world";

/* ----------------------------------- main ----------------------------------- */

async function main() {
	log(
		`soak: ${SERVERS} servers x ${PLAYERS} players, ${MINUTES} min, speed ${SPEED}, lane ${LANE}, scenario ${SCENARIO}, region ${REGION}, clock +${CLOCK_OFFSET_MS / DAY_MS}d, db ${DB_NAME}, out ${OUT}`
	);
	await mongoose.connect(DIRECT_URL, { autoIndex: false });
	if (!mongoose.connection.db?.databaseName.includes("test_soak")) {
		throw new Error("refusing: not a soak database");
	}
	await mongoose.connection.dropDatabase();
	const idxFailures = await ensureIndexes();
	log(`indexes built (${idxFailures.length} failures)`);
	if (process.argv.includes("--profile")) {
		// Every operation of the run in system.profile (op count per event transaction).
		await mongoose.connection.db?.createCollection("system.profile", {
			capped: true,
			size: 200_000_000,
		});
		await mongoose.connection.db?.command({ profile: 2, slowms: 0 });
	}
	setWorld(await seedWorld());
	boxes.push(...(await registerServers()));

	await startProxy();
	await startApi();
	log(
		`API ready on :${API_PORT} (cold start ${apiStartMs[0]} ms), mongo proxy :${PROXY_PORT}`
	);
	startSampler();

	// Players: team, medic, AFK pattern, steamId.
	for (let s = 0; s < SERVERS; s += 1) {
		for (let j = 0; j < PLAYERS; j += 1) {
			const index = s * PLAYERS + j;
			const p: P = {
				accr: { gemSec: 0, luckySec: 0, xpSec: 0 },
				active: 0,
				afkEvery: j % 8 === 1 ? 3 : 0,
				box: boxes[s] as PluginBox,
				contractDamage: 0,
				contractKills: 0,
				damage: 0,
				deaths: 0,
				failFastPurchases: 0,
				gems: 0,
				heal: 0,
				index,
				kills: 0,
				lastFlush: 0,
				lucky: 0,
				medic: j % 4 === 2,
				name: `Soak Player ${index + 1}`,
				nextFlush: 0,
				notified: false,
				playtime: 0,
				purchases: [],
				questDamage: 0,
				sessionStart: 0,
				steamId: String(76_561_198_300_000_000n + BigInt(index)),
				team: j % 2 === 0 ? 2 : 3,
				timeXpDrops: 0,
				turnIn: { attempts: 0, failFast: 0, rows: [] },
			};
			players.push(p);
			bySteam.set(p.steamId, p);
		}
	}

	mark("connect");
	for (const b of boxes) {
		b.start();
	}
	// Each server: its players join over ~30 s, a heartbeat every 10 joins.
	await Promise.all(
		boxes.map(async (b) => {
			const mine = players.filter((p) => p.box === b);
			for (const [k, p] of mine.entries()) {
				p.sessionStart = nowS();
				b.connect(p.steamId, p.name, p.team);
				if (k % 10 === 9 || k === mine.length - 1) {
					heartbeat(b);
				}
				// biome-ignore lint/performance/noAwaitInLoops: staggered joins
				await sleepV(1000);
			}
		})
	);
	await waitDrained("joins", 180_000);
	await provision(worldRef);
	log("provisioned quests / challenges / contracts / credits");
	// Let the boost cache see every human (10 s cache) before XP-bearing flushes.
	await sleepV(11_000);

	// Gameplay.
	const start = nowS();
	for (const p of players) {
		p.lastFlush = start;
		p.nextFlush = start + WINDOW_SECONDS + (p.index % WINDOW_SECONDS);
	}
	const end = start + MINUTES * 60;
	const purchaseAt = [0.12, 0.25, 0.43, 0.62, 0.84].map((x) =>
		Math.floor(start + x * MINUTES * 60)
	);
	const reconnectAt = start + Math.floor(0.47 * MINUTES * 60);
	const actions = scenario()
		.map((a) => ({ ...a, at: start + Math.floor(a.at * 60) }))
		.sort((a, z) => a.at - z.at);
	let nextAction = 0;
	let nextHeartbeat = start + 60;
	let purchaseIdx = 0;
	const reconnected = new Set<string>();
	mark("gameplay");
	const running: Promise<void>[] = [];
	while (nowS() < end) {
		const now = nowS();
		while (
			nextAction < actions.length &&
			(actions[nextAction]?.at ?? 0) <= now
		) {
			const a = actions[nextAction] as Action;
			nextAction += 1;
			mark(a.name);
			running.push(
				Promise.resolve(a.run()).catch((err: unknown) =>
					log(`action ${a.name} failed: ${String(err)}`)
				)
			);
		}
		if (now >= nextHeartbeat) {
			nextHeartbeat += 60;
			for (const b of boxes) {
				heartbeat(b);
			}
		}
		if (
			purchaseIdx < purchaseAt.length &&
			now >= (purchaseAt[purchaseIdx] ?? 0)
		) {
			purchaseIdx += 1;
			for (const p of players) {
				if (p.index % 4 === purchaseIdx % 4) {
					buy(p);
				}
			}
			log(`purchase wave ${purchaseIdx}`);
		}
		for (const p of players) {
			if (now >= p.nextFlush) {
				flushPlayer(p, now);
				p.nextFlush = now + WINDOW_SECONDS;
				if (p.notified) {
					tryTurnIn(p);
				}
			}
			// Every player reconnects once (sessions stay < 30 min: no supercharge XP).
			if (now >= reconnectAt + (p.index % 120) && !reconnected.has(p.steamId)) {
				reconnected.add(p.steamId);
				flushPlayer(p, now, false);
				p.box.disconnect(p.steamId, now - p.sessionStart);
				p.sessionStart = now;
				p.box.connect(p.steamId, p.name, p.team);
				p.lastFlush = now;
				p.nextFlush = now + WINDOW_SECONDS;
			}
		}
		// biome-ignore lint/performance/noAwaitInLoops: the game loop
		await sleepV(250);
	}
	mark("map end");
	await Promise.all(running);
	for (const b of boxes) {
		b.net = "none";
	}
	await proxyCtl({ mode: "pass" });
	// Final flush (no XP-bearing gameplay), then turn-ins, then disconnects.
	const fin = nowS();
	for (const p of players) {
		flushPlayer(p, fin, false);
	}
	await waitDrained("final counters", DRAIN_MS);
	for (let round = 0; round < 6; round += 1) {
		for (const p of players) {
			if (p.notified) {
				tryTurnIn(p);
			}
		}
		// biome-ignore lint/performance/noAwaitInLoops: turn-in rounds
		await waitDrained(`turn-ins ${round}`, Math.min(120_000, DRAIN_MS));
	}
	const bye = nowS();
	for (const p of players) {
		p.box.disconnect(p.steamId, bye - p.sessionStart);
	}
	const left = await waitDrained("disconnects", DRAIN_MS);
	mark("drained");
	for (const b of boxes) {
		b.stop();
		b.finish();
	}
	if (samplerTimer) {
		clearInterval(samplerTimer);
	}
	const proxyStats = await proxyCtl({ stats: true });
	await stopApi("SIGTERM");
	proxy?.kill();

	const verdict = await verify(left);
	const report = buildReport(verdict, proxyStats);
	writeFileSync(join(OUT, "report.json"), JSON.stringify(report, null, 2));
	console.log(JSON.stringify(report.summary, null, 2));
	for (const f of verdict.failures.slice(0, 80)) {
		console.error(`FAIL ${f}`);
	}
	if (!KEEP) {
		await mongoose.connection.dropDatabase();
		log(`dropped ${DB_NAME}`);
	}
	await mongoose.disconnect();
	process.exit(verdict.failures.length === 0 ? 0 : 1);
}

for (const sig of ["SIGINT", "SIGTERM"] as const) {
	process.on(sig, async () => {
		log(`${sig}: cleaning up`);
		api?.kill("SIGKILL");
		proxy?.kill();
		if (!KEEP) {
			await mongoose.connection.dropDatabase().catch(() => undefined);
		}
		process.exit(3);
	});
}

await main().catch(async (err: unknown) => {
	console.error(err);
	await stopApi("SIGKILL").catch(() => undefined);
	proxy?.kill();
	if (!KEEP) {
		await mongoose.connection.dropDatabase().catch(() => undefined);
	}
	process.exit(2);
});

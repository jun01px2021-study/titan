// biome-ignore-all lint/performance/useTopLevelRegex: report/parse helpers run once per run
// biome-ignore-all lint/suspicious/noUnnecessaryConditions: mismatch tallies are created lazily per area
// The report of a run: numbers from the plugin models, the samples and the API log.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { boxes } from "./fleet";
import { phaseMarks, samples } from "./metrics";
import {
	COMMUNITY,
	LANE,
	MINUTES,
	OUT,
	PLAYERS,
	SCENARIO,
	SEED,
	SERVERS,
	SPEED,
} from "./options";
import {
	counterProblems,
	nonCounterResults,
	noticeCount,
	players,
} from "./players";
import type { PluginBox } from "./plugin";
import { apiStartMs, apiStarts } from "./processes";
import type { Verdict } from "./verify";

/* ----------------------------------- report --------------------------------- */

/** Server-side view from the API's wide events (one JSON line per request). */
function apiLogStats() {
	const byRoute: Record<
		string,
		{ n: number; ms: number[]; status: Record<string, number> }
	> = {};
	const errors: Record<string, number> = {};
	for (let i = 1; i <= apiStarts; i += 1) {
		let text = "";
		try {
			text = readFileSync(join(OUT, `api-${i}.log`), "utf8");
		} catch {
			continue;
		}
		for (const m of text.matchAll(
			/\{"method":"(\w+)","path":"([^"]+)"[^\n]*?"status":(\d+),"durationMs":(\d+)/g
		)) {
			const path = String(m[2])
				.replace(/players\/\d+\/snapshot/, "players/:id/snapshot")
				.replace(/\?.*$/, "");
			const k = `${m[1]} ${path}`;
			const r = byRoute[k] ?? { ms: [], n: 0, status: {} };
			r.n += 1;
			r.ms.push(Number(m[4]));
			r.status[String(m[3])] = (r.status[String(m[3])] ?? 0) + 1;
			byRoute[k] = r;
		}
		for (const m of text.matchAll(/"message":"([^"]{0,120})/g)) {
			const k = String(m[1]);
			errors[k] = (errors[k] ?? 0) + 1;
		}
	}
	return {
		messages: Object.fromEntries(
			Object.entries(errors)
				.sort((a, z) => z[1] - a[1])
				.slice(0, 25)
		),
		routes: Object.fromEntries(
			Object.entries(byRoute).map(([k, r]) => [
				k,
				{
					n: r.n,
					p50: pct(r.ms, 0.5),
					p95: pct(r.ms, 0.95),
					p99: pct(r.ms, 0.99),
					max: Math.max(...r.ms),
					status: r.status,
				},
			])
		),
	};
}

const pct = (xs: number[], q: number) => {
	if (xs.length === 0) {
		return 0;
	}
	const s = [...xs].sort((a, z) => a - z);
	return s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? 0;
};

export function buildReport(v: Verdict, proxyStats: unknown) {
	const sum = (f: (b: PluginBox) => number) =>
		boxes.reduce((a, b) => a + f(b), 0);
	const merge = (f: (b: PluginBox) => Record<string, number>) => {
		const out: Record<string, number> = {};
		for (const b of boxes) {
			for (const [k, n] of Object.entries(f(b))) {
				out[k] = (out[k] ?? 0) + n;
			}
		}
		return out;
	};
	const sizes = boxes.flatMap((b) => b.stats.batchSizes);
	const cpu = samples.map((s) => s.apiCpuPct).filter((x) => x > 0);
	const rss = samples.map((s) => s.apiRssMb);
	const mongoCpu = samples.map((s) => s.mongoCpuPct);
	const seconds = samples.length * 2;
	const purchases = players.flatMap((p) => p.purchases);
	const purchaseOutcomes: Record<string, number> = {};
	for (const x of purchases) {
		const t = x.box.terminal.get(x.seq);
		const k = t ? `${t.status}${t.code ? ` ${t.code}` : ""}` : "unresolved";
		purchaseOutcomes[k] = (purchaseOutcomes[k] ?? 0) + 1;
	}
	const summary = {
		api: {
			coldStartMs: apiStartMs,
			cpuPct: {
				avg: cpu.reduce((a, x) => a + x, 0) / Math.max(1, cpu.length),
				p50: pct(cpu, 0.5),
				p95: pct(cpu, 0.95),
				max: Math.max(0, ...cpu),
			},
			rssMb: {
				max: Math.max(0, ...rss),
				start: rss.find((x) => x > 0) ?? 0,
				end: rss.at(-1) ?? 0,
			},
			starts: apiStarts,
		},
		checks: {
			failed: v.failures.length,
			total: v.checks,
			mismatchByArea: v.mismatch,
		},
		config: {
			community: COMMUNITY,
			lane: LANE,
			minutes: MINUTES,
			players: PLAYERS,
			scenario: SCENARIO,
			seed: SEED,
			servers: SERVERS,
			speed: SPEED,
		},
		gameEvents: v.gameEvents,
		mongod: {
			cpuPct: {
				avg: mongoCpu.reduce((a, x) => a + x, 0) / Math.max(1, mongoCpu.length),
				p95: pct(mongoCpu, 0.95),
				max: Math.max(0, ...mongoCpu),
			},
		},
		plugin: {
			batchSize: {
				avg: sizes.reduce((a, x) => a + x, 0) / Math.max(1, sizes.length),
				p50: pct(sizes, 0.5),
				p95: pct(sizes, 0.95),
			},
			batches: sum((b) => b.stats.batches),
			breakerOpens: sum((b) => b.stats.breakerOpens),
			degradedSecondsTotal: Math.round(sum((b) => b.stats.degradedMs) / 1000),
			duplicatesAnswered: sum((b) => b.stats.duplicates),
			eventsEmitted: sum((b) => b.nextSeq - 1),
			eventsSentInBatches: sum((b) => b.stats.batchEvents),
			expiredLocally: sum((b) => b.stats.expiredLocally),
			failFast: sum((b) => b.stats.failFast),
			httpStatus: merge((b) => b.stats.httpStatus),
			maxDepthPerBox: Math.max(...boxes.map((b) => b.stats.maxDepth)),
			maxDepthFleet: Math.max(0, ...samples.map((s) => s.depthSum)),
			netErrors: sum((b) => b.stats.netErrors),
			notices: noticeCount,
			probes: sum((b) => b.stats.probes),
			requests: merge((b) => b.stats.requests),
			requestsPerSecond: Object.fromEntries(
				Object.entries(merge((b) => b.stats.requests)).map(([k, n]) => [
					k,
					Number((n / Math.max(1, seconds)).toFixed(2)),
				])
			),
			retries: merge((b) => b.stats.retries),
			snapshot304: sum((b) => b.stats.snapshot304),
			snapshotSections: merge((b) => b.stats.snapshotSections),
			statuses: merge((b) => b.stats.statuses),
			timeouts: sum((b) => b.stats.timeouts),
		},
		proxy: proxyStats,
		purchases: {
			outcomes: purchaseOutcomes,
			failFast: players.reduce((a, p) => a + p.failFastPurchases, 0),
		},
		resultsByType: nonCounterResults,
		counterProblems: counterProblems.slice(0, 20),
		turnIns: {
			attempts: players.reduce((a, p) => a + p.turnIn.attempts, 0),
			failFast: players.reduce((a, p) => a + p.turnIn.failFast, 0),
			notified: players.filter((p) => p.notified).length,
		},
	};
	return {
		apiLog: apiLogStats(),
		failures: v.failures,
		ledgerByReason: v.byReason,
		phases: phaseMarks,
		samples,
		summary,
	};
}

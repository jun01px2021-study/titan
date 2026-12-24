// biome-ignore-all lint/complexity/noExcessiveCognitiveComplexity: a probe harness whose phases (setup, gameplay loop, verification) read top to bottom
// biome-ignore-all lint/performance/useTopLevelRegex: report/parse helpers run once per run
// CPU, memory and queue depth, sampled every two seconds of a run.
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "bun";

import { realNow } from "./clock";
import { boxes } from "./fleet";
import { CLOCK_BASE, log, OUT, vmin } from "./options";
import { api } from "./processes";

/* ---------------------------------- metrics --------------------------------- */

const CLK_TCK = 100;
function procStat(pid: number): { cpu: number; rss: number } | null {
	try {
		const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
		const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
		const cpu = (Number(fields[11]) + Number(fields[12])) / CLK_TCK;
		const status = readFileSync(`/proc/${pid}/status`, "utf8");
		const rss = Number(/VmRSS:\s+(\d+)/.exec(status)?.[1] ?? "0") * 1024;
		return { cpu, rss };
	} catch {
		return null;
	}
}
const mongodPid = Number(
	spawnSync(["pgrep", "-o", "-x", "mongod"]).stdout.toString().trim() || "0"
);

interface Sample {
	apiCpuPct: number;
	apiRssMb: number;
	batchReqPerS: number;
	degraded: number;
	depthMax: number;
	depthSum: number;
	eventsPerS: number;
	mongoCpuPct: number;
	otherReqPerS: number;
	t: number;
	vmin: number;
}
export const samples: Sample[] = [];
export const phaseMarks: { at: number; name: string }[] = [];
export let samplerTimer: ReturnType<typeof setInterval> | null = null;

export function startSampler() {
	let last = {
		api: api?.pid ? procStat(api.pid) : null,
		batch: 0,
		events: 0,
		mongo: mongodPid ? procStat(mongodPid) : null,
		other: 0,
		pid: api?.pid ?? 0,
		t: realNow(),
	};
	const SAMPLE_MS = 2000;
	samplerTimer = setInterval(() => {
		const t = realNow();
		const dt = (t - last.t) / 1000;
		const apiPid = api?.pid ?? 0;
		const a = apiPid ? procStat(apiPid) : null;
		const m = mongodPid ? procStat(mongodPid) : null;
		let batch = 0;
		let other = 0;
		let events = 0;
		let depthSum = 0;
		let depthMax = 0;
		let degraded = 0;
		for (const b of boxes) {
			for (const [k, v] of Object.entries(b.stats.requests)) {
				if (k === "batch") {
					batch += v;
				} else {
					other += v;
				}
			}
			events += b.stats.batchEvents;
			depthSum += b.depth;
			depthMax = Math.max(depthMax, b.depth);
			degraded += b.state === "Online" ? 0 : 1;
		}
		const sameApi = last.pid === apiPid && a && last.api;
		const s: Sample = {
			apiCpuPct:
				sameApi && a && last.api ? (100 * (a.cpu - last.api.cpu)) / dt : 0,
			apiRssMb: a ? Math.round(a.rss / 1_048_576) : 0,
			batchReqPerS: (batch - last.batch) / dt,
			depthMax,
			depthSum,
			degraded,
			eventsPerS: (events - last.events) / dt,
			mongoCpuPct: m && last.mongo ? (100 * (m.cpu - last.mongo.cpu)) / dt : 0,
			otherReqPerS: (other - last.other) / dt,
			t: Math.round((t - CLOCK_BASE) / 1000),
			vmin: Number(vmin().toFixed(2)),
		};
		samples.push(s);
		appendFileSync(join(OUT, "samples.jsonl"), `${JSON.stringify(s)}\n`);
		last = { api: a, batch, events, mongo: m, other, pid: apiPid, t };
	}, SAMPLE_MS);
}

export function mark(name: string) {
	phaseMarks.push({ at: Math.round((realNow() - CLOCK_BASE) / 1000), name });
	log(`== ${name}`);
}

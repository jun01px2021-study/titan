// biome-ignore-all lint/complexity/noVoid: fire-and-forget child-process and timer promises
// The faults of a run and when they start (listed in game-soak.ts).
import { sleep } from "bun";

import { realNow } from "./clock";
import { boxes } from "./fleet";
import { log, MINUTES, SCENARIO, SERVERS, sleepV } from "./options";
import type { NetFault, PluginBox } from "./plugin";
import { apiStartMs, proxyCtl, startApi, stopApi } from "./processes";

/* --------------------------------- scenario --------------------------------- */

export interface Action {
	at: number;
	name: string;
	run: () => Promise<void> | void;
}

function setNet(list: PluginBox[], fault: NetFault) {
	for (const b of list) {
		b.net = fault;
	}
}

async function killMidBatch(signal: "SIGKILL" | "SIGTERM", downMs: number) {
	const until = realNow() + 20_000;
	// biome-ignore lint/suspicious/noExplicitAny: test probe reads a private flag
	const inflight = () => boxes.filter((b) => (b as any).inFlight).length;
	while (inflight() < 3 && realNow() < until) {
		// biome-ignore lint/performance/noAwaitInLoops: waiting for a busy moment
		await sleep(5);
	}
	log(`${signal} API with ${inflight()} batches in flight`);
	await stopApi(signal);
	await sleep(downMs);
	await startApi();
	log(`API back (cold start ${apiStartMs.at(-1)} ms)`);
}

export function scenario(): Action[] {
	if (SCENARIO === "none") {
		return [];
	}
	const m = MINUTES;
	const f = (x: number) => x * m;
	const some = (n: number, off = 0) =>
		boxes
			.filter((_, i) => (i + off) % Math.max(1, Math.floor(SERVERS / n)) === 0)
			.slice(0, n);
	return [
		{
			at: f(0.2),
			name: "lb503 all (backend 5xx)",
			run: () => setNet(boxes, "lb503"),
		},
		{ at: f(0.3), name: "lb503 end", run: () => setNet(boxes, "none") },
		{
			at: f(0.36),
			name: "lost responses on 8 boxes",
			run: () => setNet(some(8), "lost"),
		},
		{ at: f(0.393), name: "lost end", run: () => setNet(boxes, "none") },
		{
			at: f(0.4),
			name: "dup deliveries on 8 boxes",
			run: () => setNet(some(8, 1), "dup"),
		},
		{ at: f(0.466), name: "dup end", run: () => setNet(boxes, "none") },
		{ at: f(0.48), name: "plugin reboot box 3", run: () => boxes[2]?.reboot() },
		{
			at: f(0.5),
			name: "SIGKILL API mid-batch (20 s down)",
			run: () => killMidBatch("SIGKILL", 20_000),
		},
		{
			at: f(0.58),
			name: "slow mongo +30ms",
			run: async () => void (await proxyCtl({ mode: "delay", ms: 30 })),
		},
		{
			at: f(0.68),
			name: "slow mongo end",
			run: async () => void (await proxyCtl({ mode: "pass" })),
		},
		{
			at: f(0.72),
			name: "mongo partition 60 s",
			run: async () => {
				await proxyCtl({ mode: "partition" });
				await sleepV(60_000);
				await proxyCtl({ mode: "pass" });
				log("mongo partition healed");
			},
		},
		{
			at: f(0.8),
			name: "hang all (timeouts)",
			run: () => setNet(boxes, "hang"),
		},
		{ at: f(0.866), name: "hang end", run: () => setNet(boxes, "none") },
		{
			at: f(0.9),
			name: "SIGTERM API (graceful) mid-batch",
			run: () => killMidBatch("SIGTERM", 3000),
		},
	];
}

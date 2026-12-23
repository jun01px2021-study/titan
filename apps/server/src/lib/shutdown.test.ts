// Graceful shutdown against a real Bun server: an in-flight request still
// gets its response, jobs and background workers are stopped, readiness flips to draining, and the
// process exits 0 (deadline forces the rest).
import { afterEach, expect, test } from "bun:test";
import { serve, sleep, sleepSync } from "bun";

import { isDraining, resetDrain } from "./drain";
import { readiness, resetHealth } from "./health";
import { createShutdown } from "./shutdown";

afterEach(() => {
	resetHealth();
	resetDrain();
});

const slowServer = (delayMs: number) =>
	serve({
		async fetch() {
			await sleep(delayMs);
			return new Response("done");
		},
		port: 0,
	});

test("SIGTERM during a slow request: the request completes, then exit 0", async () => {
	const server = slowServer(400);
	const steps: string[] = [];
	let exitCode: number | null = null;
	const shutdown = createShutdown({
		disconnect: () => {
			steps.push("disconnect");
			return Promise.resolve();
		},
		exit: (code) => {
			exitCode = code;
		},
		server,
		stopBackground: () => {
			steps.push("stopBackground");
			return Promise.resolve();
		},
		stopJobs: ({ graceMs }) => {
			steps.push(`stopJobs:${graceMs > 0}`);
			return Promise.resolve();
		},
	});

	const inFlight = fetch(server.url);
	await sleep(50);
	const done = shutdown("SIGTERM");
	// A repeated signal does not start a second shutdown.
	expect(shutdown("SIGTERM")).toBe(done);
	// It drains once the process is calm.
	while (!isDraining()) {
		// biome-ignore lint/performance/noAwaitInLoops: waiting for one state
		await sleep(5);
	}
	expect((await readiness()).reason).toBe("draining");
	// Requests that hold their answer open (game long-polls) are told at once.
	expect(isDraining()).toBe(true);

	const response = await inFlight;
	expect(response.status).toBe(200);
	expect(await response.text()).toBe("done");
	await done;
	// Jobs and the game rev watcher stop before the database disconnects.
	expect(steps).toEqual(["stopJobs:true", "stopBackground", "disconnect"]);
	expect(exitCode as number | null).toBe(0);
	// The listener is closed.
	expect(fetch(server.url)).rejects.toThrow();
});

test("requests queued up behind a busy moment at the signal are answered, not reset", async () => {
	const server = serve({ fetch: () => new Response("done"), port: 0 });
	let exitCode: number | null = null;
	const shutdown = createShutdown({
		disconnect: () => Promise.resolve(),
		exit: (code) => {
			exitCode = code;
		},
		server,
		stopJobs: () => Promise.resolve(),
	});
	const burst = Array.from({ length: 12 }, async () => {
		const response = await fetch(server.url);
		return response.text();
	});
	sleepSync(80);
	const done = shutdown("SIGTERM");
	expect(await Promise.all(burst)).toEqual(new Array(12).fill("done"));
	await done;
	expect(exitCode as number | null).toBe(0);
});

test("the deadline force-closes connections that do not finish", async () => {
	const server = slowServer(5000);
	let exitCode: number | null = null;
	const shutdown = createShutdown(
		{
			disconnect: () => Promise.resolve(),
			exit: (code) => {
				exitCode = code;
			},
			server,
			stopJobs: () => Promise.resolve(),
		},
		{ deadlineMs: 300 }
	);
	const inFlight = fetch(server.url).catch(() => null);
	await sleep(50);
	const started = Date.now();
	await shutdown("SIGTERM");
	expect(Date.now() - started).toBeLessThan(2000);
	expect(exitCode as number | null).toBe(0);
	await inFlight;
});

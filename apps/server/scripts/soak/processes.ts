// The two child processes of a run: the API and the mongo-proxy before it.
import { join } from "node:path";
import { file, type Subprocess, sleep, spawn } from "bun";

import { realNow } from "./clock";
import { TEST_ENV } from "./env";
import {
	API_PORT,
	CLOCK_BASE,
	CLOCK_OFFSET_MS,
	DB_NAME,
	OUT,
	PROXY_PORT,
	SERVER_DIR,
	SPEED,
} from "./options";

/* --------------------------------- processes -------------------------------- */

export let api: Subprocess | null = null;
export let apiStarts = 0;
export const apiStartMs: number[] = [];
export let proxy: Subprocess<"ignore", "pipe", "pipe"> | null = null;
let proxyReplies: ((m: unknown) => void)[] = [];

export async function startProxy() {
	proxy = spawn(
		[
			"bun",
			join(import.meta.dir, "mongo-proxy.ts"),
			String(PROXY_PORT),
			"127.0.0.1",
			"27017",
		],
		{
			ipc(message) {
				const waiters = proxyReplies;
				proxyReplies = [];
				for (const w of waiters) {
					w(message);
				}
			},
			stderr: "pipe",
			stdout: "pipe",
		}
	) as typeof proxy;
	await new Promise((r) => proxyReplies.push(r));
}

export function proxyCtl(msg: Record<string, unknown>): Promise<unknown> {
	return new Promise((resolve) => {
		proxyReplies.push(resolve);
		proxy?.send(msg);
	});
}

export async function startApi() {
	const begin = realNow();
	apiStarts += 1;
	const logFile = file(join(OUT, `api-${apiStarts}.log`));
	api = spawn(
		[
			"bun",
			"--preload",
			join(import.meta.dir, "api-preload.ts"),
			"src/index.ts",
		],
		{
			cwd: SERVER_DIR,
			env: {
				...(process.env as Record<string, string>),
				...TEST_ENV,
				DATABASE_URL: `mongodb://127.0.0.1:${PROXY_PORT}/${DB_NAME}?directConnection=true`,
				GAME_API_ALLOW_HTTP: "true",
				GAME_REV_WATCHER: process.env.SOAK_REV_WATCHER ?? "true",
				HYPE_TEST_SESSIONS: "false",
				JOBS_ENABLED: "false",
				NODE_ENV: "production",
				PORT: String(API_PORT),
				PUSH_ENABLED: "false",
				TRUSTED_PROXY_HOPS: "0",
				SOAK_CLOCK_BASE: String(CLOCK_BASE),
				SOAK_CLOCK_OFFSET: String(CLOCK_OFFSET_MS),
				SOAK_SPEED: String(SPEED),
			},
			stderr: file(join(OUT, `api-${apiStarts}.err`)),
			stdout: logFile,
		}
	);
	for (let i = 0; i < 600; i += 1) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: polling readiness
			const res = await fetch(`http://127.0.0.1:${API_PORT}/readyz`);
			if (res.status === 200) {
				apiStartMs.push(realNow() - begin);
				return;
			}
		} catch {
			// not listening yet
		}
		await sleep(100);
	}
	throw new Error("API did not become ready");
}

export async function stopApi(signal: "SIGKILL" | "SIGTERM") {
	const p = api;
	api = null;
	if (!p) {
		return;
	}
	p.kill(signal);
	await p.exited;
}

export const baseUrl = () => `http://127.0.0.1:${API_PORT}`;

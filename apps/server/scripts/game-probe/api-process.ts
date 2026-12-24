// The API under test, as its own process.
import { spawn } from "node:child_process";
import { createWriteStream, readFileSync } from "node:fs";
import { join } from "node:path";

import { DB_URL, PORT, SERVER_DIR } from "./options";

const VMRSS_RE = /VmRSS:\s+(\d+)/;

/* ---------------------------------- spawn ------------------------------------ */

export const LOG_PATH = join(
	process.env.PROBE_LOG_DIR ?? "/tmp",
	`game-probe-server-${PORT}.log`
);

export function startServer() {
	const env: Record<string, string> = {
		...(process.env as Record<string, string>),
		BETTER_AUTH_SECRET: "probe-only-secret-0123456789abcdefghijklmnop",
		BETTER_AUTH_URL: `http://localhost:${PORT}`,
		CORS_ORIGIN: `http://localhost:${PORT}`,
		DATABASE_URL: DB_URL,
		GAME_API_ALLOW_HTTP: "true",
		GAME_REV_WATCHER: "true",
		HOST: "127.0.0.1",
		JOBS_ENABLED: "false",
		NODE_ENV: "production",
		POLAR_SUCCESS_URL: `http://localhost:${PORT}/success`,
		PORT: String(PORT),
		PUSH_ENABLED: "false",
		TRUSTED_ORIGINS: `http://localhost:${PORT}`,
		// The probe gives every logical client its own X-Forwarded-For.
		TRUSTED_PROXY_HOPS: "1",
	};
	const out = createWriteStream(LOG_PATH);
	const child = spawn("bun", ["src/index.ts"], {
		cwd: SERVER_DIR,
		env,
		stdio: ["ignore", "pipe", "pipe"],
	});
	child.stdout?.on("data", (d) => out.write(d));
	child.stderr?.on("data", (d) => out.write(d));
	return child;
}

export function rssKb(pid: number | undefined): number | null {
	if (!pid) {
		return null;
	}
	try {
		const m = VMRSS_RE.exec(readFileSync(`/proc/${pid}/status`, "utf8"));
		return m ? Number(m[1]) : null;
	} catch {
		return null;
	}
}

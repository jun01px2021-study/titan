// A read never hangs: with a slow or missing database the caller gets a clear
// 503 in seconds. Three limits for a GET (or HEAD) of the API:
//   - the database cannot be reached: DATABASE_UNAVAILABLE after 5 s, half of
//     what the driver waits, and still longer than a normal change of primary;
//   - anything else that takes long: READ_TIMEOUT after 15 s;
//   - each Mongoose read made for it is stopped by MongoDB after 30 s. That is
//     longer than the answer waits, so a slow read that fills a cache can
//     still finish, but a stuck one does not pile up under every retry.
// Writes have no deadline: giving up on one says nothing about its outcome.
// Not here either: sign-in (its callback is a GET that writes), the game
// servers' routes (they hold a call open on purpose and have limits of their
// own) and the long reads of @hype/contracts/read-limits. A live stream is
// answered at once, so the deadline is over before its first event.
import { AsyncLocalStorage } from "node:async_hooks";
import { isLongRead, READ_LIMIT_MS } from "@hype/contracts/read-limits";
import { mongoose } from "@hype/db";
import { createMiddleware } from "hono/factory";

import type { AppEnv } from "./http";
import { isGameServerRoute } from "./session-reads";

export interface ReadLimits {
	/** Wait for a database that cannot be reached. */
	databaseMs: number;
	/** One Mongoose read. */
	queryMs: number;
	/** The whole answer. */
	readMs: number;
}

const LIMITS: ReadLimits = {
	databaseMs: 5000,
	queryMs: 30_000,
	readMs: READ_LIMIT_MS,
};

/** Rendered as `503 READ_TIMEOUT` (lib/error-response.ts). */
export class ReadTimeoutError extends Error {
	override name = "ReadTimeoutError";
}

/** Rendered as `503 DATABASE_UNAVAILABLE` (lib/error-response.ts). */
export class DatabaseDownError extends Error {
	override name = "DatabaseDownError";
}

/* ------------------------------ one query ------------------------------- */

const queryLimit = new AsyncLocalStorage<number>();

const LIMITED_OPS: ReadonlySet<string> = new Set([
	"countDocuments",
	"distinct",
	"estimatedDocumentCount",
	"find",
	"findOne",
]);

interface Runnable {
	/** A Mongoose query's operation; an aggregation has none. */
	op?: string;
	options?: { maxTimeMS?: number };
}
type Exec = (this: Runnable, ...args: unknown[]) => unknown;

/** Gives a read made inside a limited request its `maxTimeMS`. */
function limited(exec: Exec): Exec {
	return function run(...args) {
		const ms = queryLimit.getStore();
		if (
			ms !== undefined &&
			this.options &&
			this.options.maxTimeMS === undefined &&
			(this.op === undefined || LIMITED_OPS.has(this.op))
		) {
			this.options.maxTimeMS = ms;
		}
		return exec.apply(this, args);
	};
}

// `bun --hot` runs this file again: wrap Mongoose once per process.
const registry = globalThis as { __hypeReadLimit?: boolean };
if (!registry.__hypeReadLimit) {
	registry.__hypeReadLimit = true;
	for (const { prototype } of [mongoose.Query, mongoose.Aggregate]) {
		const target = prototype as unknown as { exec: Exec };
		target.exec = limited(target.exec);
	}
}

/** Runs `read` with a time limit on every Mongoose read it makes. */
export const withQueryLimit = <T>(ms: number, read: () => T): T =>
	queryLimit.run(ms, read);

/* ----------------------------- one request ------------------------------ */

const CONNECTED = 1;
const databaseDown = (): boolean =>
	mongoose.connection.readyState !== CONNECTED;

/** Whether a request gets a deadline. */
export const hasDeadline = (method: string, path: string): boolean =>
	(method === "GET" || method === "HEAD") &&
	!path.startsWith("/api/auth/") &&
	!isGameServerRoute(path) &&
	!isLongRead(path);

/** `run`, or the error of the first limit it goes past. */
export async function beforeDeadline<T>(
	run: () => Promise<T>,
	limits: Pick<ReadLimits, "databaseMs" | "readMs">,
	isDown: () => boolean = databaseDown
): Promise<T> {
	const timers: ReturnType<typeof setTimeout>[] = [];
	const late = new Promise<never>((_resolve, reject) => {
		timers.push(
			setTimeout(() => {
				if (isDown()) {
					reject(new DatabaseDownError("The database cannot be reached"));
				}
			}, limits.databaseMs),
			setTimeout(
				() => reject(new ReadTimeoutError("The answer took too long")),
				limits.readMs
			)
		);
	});
	try {
		return await Promise.race([run(), late]);
	} finally {
		for (const timer of timers) {
			clearTimeout(timer);
		}
	}
}

/** Before the session is loaded: that is a database read as well. */
export const readDeadline = (limits: ReadLimits = LIMITS) =>
	createMiddleware<AppEnv>((c, next) =>
		hasDeadline(c.req.method, c.req.path)
			? beforeDeadline(() => withQueryLimit(limits.queryMs, next), limits)
			: next()
	);

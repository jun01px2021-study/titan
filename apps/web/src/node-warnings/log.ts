// Node's own warnings in the web server's log: each one in full the first
// time, with the place it comes from, then only at its 10th, 100th, 1,000th
// time. Node prints every one again without a place, and one of them filled
// nine tenths of the log (#2104).
//
// Loaded before the server (apps/web/Dockerfile: `node --import`).

import type { EventEmitter } from "node:events";
import { ServerResponse } from "node:http";

/** What Node adds to "too many listeners" (MaxListenersExceededWarning). */
interface NodeWarning extends Error {
	emitter?: EventEmitter;
	type?: string | symbol;
}

/** Different warnings remembered; the ones after that share one count. */
const REMEMBERED = 200;
/**
 * Listeners one answer may have before Node warns. An answer that Next.js
 * passes on from the API has 11 different ones, each added once; varlock's
 * scan for secrets adds the last. Node's own limit of 10 warned about every
 * such answer (#2104). A pile that grows still warns.
 */
export const ANSWER_LISTENERS = 20;
const SPACES = /\s+/g;
/** 10, 100, 1000 and so on. */
const ROUND = /^10+$/;

/**
 * The listeners on the object a warning is about, the most common first: a
 * piece of each one's code, as the stack only has the last one that was added.
 */
export function listenersOf({ emitter, type }: NodeWarning): string[] {
	if (!(emitter && type)) {
		return [];
	}
	const counts = new Map<string, number>();
	for (const listener of emitter.listeners(type)) {
		const code = String(listener).replace(SPACES, " ").slice(0, 160);
		counts.set(code, (counts.get(code) ?? 0) + 1);
	}
	return [...counts]
		.sort(([, a], [, b]) => b - a)
		.map(([code, count]) => `    ${count} x ${code}`);
}

/** What to log of a warning, or null when it says nothing new. */
export function warningText(
	seen: Map<string, number>,
	warning: NodeWarning
): string | null {
	const title = `${warning.name}: ${warning.message}`;
	const place = warning.stack ?? title;
	const key = seen.has(place) || seen.size < REMEMBERED ? place : "others";
	const count = (seen.get(key) ?? 0) + 1;
	seen.set(key, count);
	if (count === 1) {
		return [place, ...listenersOf(warning)].join("\n");
	}
	return ROUND.test(String(count)) ? `${title} (${count} times)` : null;
}

if (process.env.NODE_ENV === "production") {
	ServerResponse.prototype.setMaxListeners(ANSWER_LISTENERS);
	const seen = new Map<string, number>();
	// Node's own printer is a listener too.
	process.removeAllListeners("warning");
	process.on("warning", (warning) => {
		const text = warningText(seen, warning);
		if (text) {
			console.error(text);
		}
	});
}

// Next's data cache keeps the last good answer of a public read. When its time
// is up it shows that copy once more and asks again behind it, but a 404 is
// never stored: something switched off or removed would show its old page for
// ever (#314). So a copy long past its time is asked for again first.

import { PAGE_READ_LIMIT_MS } from "@hype/contracts/read-limits";

import { answerWithin } from "./api-restart";

/** A copy may be this much older than its time (the refresh behind it). */
const GRACE_MS = 60_000;

const MINUTE_MS = 60_000;

/** Whether this answer was sent longer ago than `seconds` and the grace. */
export function isOutdated(
	res: Response,
	seconds: number,
	now: number = Date.now()
): boolean {
	const sent = Date.parse(res.headers.get("date") ?? "");
	return now - sent > seconds * 1000 + GRACE_MS;
}

/** What the API says now. Shared for a minute, so many visits ask once. */
const askNow = (url: string, now: number): Promise<Response> =>
	fetch(url, {
		headers: {
			accept: "application/json",
			// Part of the cache key: the old copy can't answer again.
			"x-read-minute": String(Math.floor(now / MINUTE_MS)),
		},
		next: { revalidate: 60 },
	});

/**
 * `res`, or what the API says now when `res` is an outdated copy. While the
 * API is down, busy or silent the old copy is still the better answer.
 */
export async function freshInstead(
	res: Response,
	url: string,
	seconds: number,
	ask: typeof askNow = askNow,
	now: number = Date.now()
): Promise<Response> {
	if (!isOutdated(res, seconds, now)) {
		return res;
	}
	const fresh = await answerWithin(ask(url, now), PAGE_READ_LIMIT_MS).catch(
		() => null
	);
	return fresh && (fresh.ok || fresh.status === 404) ? fresh : res;
}

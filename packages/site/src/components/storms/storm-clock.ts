// The Overcharge Storm's times (#1973), pure and unit tested: which Storm to
// show, how its countdown reads, when to draw it again and when to ask the
// API again. Every `now` is the API's clock in epoch ms, so a countdown is
// right on a PC whose own clock is not.
import type { Storm, StormsAnswer } from "@hype/contracts/overcharge-storm";

import { zoneLabel, zoneOffset } from "@/lib/zone";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Ask again at least this often: staff can start or cancel one at any time. */
const LONGEST_WAIT = 5 * MINUTE;
const SHORTEST_WAIT = 2 * SECOND;
/** Pages do not all ask in the second a Storm starts or ends. */
const SPREAD = 4 * SECOND;
/** After a read that failed. */
export const STORM_RETRY_MS = 30 * SECOND;

export interface ShownStorm {
	running: boolean;
	storm: Storm;
}

/** The Storm that is on, else the next one. One that ended is skipped. */
export function shownStorm(
	{ active, upcoming }: StormsAnswer,
	now: number
): ShownStorm | null {
	const [storm] = [...(active ? [active] : []), ...upcoming]
		.filter(({ endsAt }) => Date.parse(endsAt) > now)
		.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
	return storm ? { running: Date.parse(storm.startsAt) <= now, storm } : null;
}

/** The moment `shown` starts, or ends when it is on. */
export const stormTurn = ({ running, storm }: ShownStorm): number =>
	Date.parse(running ? storm.endsAt : storm.startsAt);

/** "4:09" under an hour, "3h 05m" above it. Counts the running second. */
export function stormClock(ms: number): string {
	const seconds = Math.max(0, Math.ceil(ms / SECOND));
	const two = (n: number) => String(n).padStart(2, "0");
	if (seconds < 3600) {
		return `${Math.floor(seconds / 60)}:${two(seconds % 60)}`;
	}
	const minutes = Math.ceil(seconds / 60);
	return `${Math.floor(minutes / 60)}h ${two(minutes % 60)}m`;
}

/** "Today, 18:00 to 18:15 SGT" on the clock of `zone`. */
export function stormTimes(storm: Storm, now: number, zone: string): string {
	const wall = (ms: number) =>
		new Date(ms + zoneOffset(ms, zone) * MINUTE).toISOString();
	const start = Date.parse(storm.startsAt);
	const from = wall(start);
	const to = wall(Date.parse(storm.endsAt));
	const today = wall(now).slice(0, 10);
	const tomorrow = wall(now + DAY).slice(0, 10);
	const day = from.slice(0, 10);
	const names: Record<string, string> = {
		[today]: "Today, ",
		[tomorrow]: "Tomorrow, ",
	};
	return `${names[day] ?? ""}${from.slice(11, 16)} to ${to.slice(11, 16)} ${zoneLabel(start, zone)}`;
}

/** How long the countdown on screen stays right; `null` while there is none. */
export function stormTick(
	answer: StormsAnswer,
	now: number,
	runningOnly: boolean
): number | null {
	const shown = shownStorm(answer, now);
	if (!shown) {
		return null;
	}
	const left = stormTurn(shown) - now;
	if (runningOnly && !shown.running) {
		return left;
	}
	return left > HOUR
		? Math.min(left - HOUR, 30 * SECOND)
		: left % SECOND || SECOND;
}

/**
 * How long to wait before asking the API again: just after the shown Storm
 * starts or ends, and at least every five minutes from the last answer on.
 * `spread` (0 to 1) is this page's own place in the crowd.
 */
export function nextStormAsk(
	answer: StormsAnswer,
	now: number,
	spread: number
): number {
	const shown = shownStorm(answer, now);
	const later = (0.5 + spread * (SPREAD / SECOND)) * SECOND;
	const due = Math.min(
		Date.parse(answer.now) + LONGEST_WAIT + later,
		shown ? stormTurn(shown) + later : Number.POSITIVE_INFINITY
	);
	return Math.max(SHORTEST_WAIT, due - now);
}

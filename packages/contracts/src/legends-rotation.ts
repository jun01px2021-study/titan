// Global boss rotation of Return of the Legends (#871). The community "damage
// the global boss" contracts (#775) aim at one legend at a time. The legends
// still standing share the UTC day equally (#1614): about 3 h 26 min each
// while all seven stand, 4 h with six. The order runs I to VII on even UTC
// days and VII to I on odd ones, so a legend whose turn fell in quiet hours
// one day lands in other hours the next.
//
// When a legend falls, the turns that already ran stay as they were:
// - in its own turn: the next one takes over at that moment, and those still
//   to come share the rest of the day. With none left to come, the first of
//   tomorrow's order has the rest;
// - outside its turn: the running turn goes on to its end, and those still to
//   come share the time after it.
// Once all seven are down they all rotate again, for fun.
//
// Everything here is computed from the clock and the moment each legend fell,
// with a fixed reset at 00:00 UTC: the API, the site, the Discord bot and the
// game servers agree without a job or a stored schedule, and a moment in the
// past keeps the target it had. Each legend keeps its own shared health
// between turns (that lives with the legend, not here).

/** Legends in the rotation (LEGEND_COUNT in legends-hunt.ts). */
export const ROTATION_TURNS = 7;

/** A rotation day: 00:00 to 24:00 UTC. */
export const ROTATION_DAY_MS = 86_400_000;

/**
 * From this moment a defeated legend has no turn (#1614). One that fell
 * earlier leaves the rotation here, so the turns before it stay as they ran.
 */
export const ROTATION_STANDING_FROM = new Date("2026-12-23T07:00:00.000Z");

/** What the rotation reads of a legend. One that is not listed is standing. */
export interface LegendFall {
	/** When it was beaten; null while it stands. */
	beatenAt: Date | string | null;
	slot: number;
}

/** One turn of the rotation. */
export interface RotationTurn {
	/** UTC day number (days since 1970-01-01). */
	day: number;
	/** End of the turn (start of the next one). */
	endsAt: Date;
	/** True on the days that run VII to I. */
	reversed: boolean;
	/** The slot (1 to 7) of the legend that is the target in this turn. */
	slot: number;
	/** Start of the turn. */
	startsAt: Date;
	/** Index of the turn in its day, from 0. */
	turn: number;
}

/** A turn while the day is worked out, in ms. */
interface Span {
	from: number;
	slot: number;
	to: number;
}

/** A legend that left the rotation, and when. */
interface Fall {
	at: number;
	slot: number;
}

/** UTC day number of `at`. */
export function rotationDay(at: Date): number {
	return Math.floor(at.getTime() / ROTATION_DAY_MS);
}

/** True on the days whose order runs from the last slot to the first. */
export function rotationReversed(day: number): boolean {
	return Math.abs(day % 2) === 1;
}

/** Every slot in the order of `day`. */
function orderOf(day: number): number[] {
	const slots = Array.from({ length: ROTATION_TURNS }, (_, i) => i + 1);
	return rotationReversed(day) ? slots.reverse() : slots;
}

/**
 * `from` to `to` in equal turns, one per slot. The time may not split into
 * whole milliseconds, so each boundary is rounded on its own: the turns tile
 * it with no gap.
 */
function share(from: number, to: number, slots: readonly number[]): Span[] {
	const edge = (i: number) =>
		from + Math.round((i * (to - from)) / slots.length);
	return slots.map((slot, i) => ({ from: edge(i), slot, to: edge(i + 1) }));
}

/** The legends out of the rotation before `end`, the first to fall first. */
function fallsBefore(legends: readonly LegendFall[], end: number): Fall[] {
	const start = ROTATION_STANDING_FROM.getTime();
	return legends
		.flatMap(({ beatenAt, slot }) =>
			beatenAt
				? [{ at: Math.max(start, new Date(beatenAt).getTime()), slot }]
				: []
		)
		.filter((fall) => fall.at < end)
		.sort((a, b) => a.at - b.at || a.slot - b.slot);
}

/** The turns that began before `at`, the last one cut there. */
function until(plan: readonly Span[], at: number): Span[] {
	return plan
		.filter((span) => span.from < at)
		.map((span) => ({ ...span, to: Math.min(span.to, at) }));
}

/** The turns still on or to come at `at`, the first one cut there. */
function since(plan: readonly Span[], at: number): Span[] {
	return plan
		.filter((span) => span.to > at)
		.map((span) => ({ ...span, from: Math.max(span.from, at) }));
}

/** The day's turns after a fall in it; `standing` are left, in its order. */
function afterFall(
	plan: readonly Span[],
	fall: Fall,
	standing: readonly number[]
): Span[] {
	const [running, ...later] = since(plan, fall.at);
	const first = standing.at(-1);
	if (!running || first === undefined) {
		return [...plan];
	}
	const end = later.at(-1)?.to ?? running.to;
	const rest = later.map((span) => span.slot).filter((s) => s !== fall.slot);
	if (running.slot !== fall.slot && rest.length === later.length) {
		// Its turn of today is over: nothing moves.
		return [...plan];
	}
	if (running.slot === fall.slot) {
		// The last of today's order is the first of tomorrow's.
		const slots = rest.length > 0 ? rest : [first];
		return [...until(plan, fall.at), ...share(fall.at, end, slots)];
	}
	if (rest.length > 0) {
		return [...until(plan, running.to), ...share(running.to, end, rest)];
	}
	return until(plan, running.to).map((span) =>
		span.to === running.to ? { ...span, to: end } : span
	);
}

/** Every turn of `day`, the ones of legends that fell since too. */
function dayPlan(day: number, legends: readonly LegendFall[]): Span[] {
	const start = day * ROTATION_DAY_MS;
	const end = start + ROTATION_DAY_MS;
	const falls = fallsBefore(legends, end);
	const order = orderOf(day);
	const allSeven = share(start, end, order);
	const standingAt = (at: number) =>
		order.filter((slot) => !falls.some((f) => f.slot === slot && f.at <= at));
	const morning = standingAt(start);
	let plan = morning.length > 0 ? share(start, end, morning) : allSeven;
	for (const fall of falls) {
		if (fall.at > start) {
			const standing = standingAt(fall.at);
			plan =
				standing.length > 0
					? afterFall(plan, fall, standing)
					: [...until(plan, fall.at), ...since(allSeven, fall.at)];
		}
	}
	return plan;
}

function turnsOf(day: number, legends: readonly LegendFall[]): RotationTurn[] {
	const reversed = rotationReversed(day);
	return dayPlan(day, legends).map((span, turn) => ({
		day,
		endsAt: new Date(span.to),
		reversed,
		slot: span.slot,
		startsAt: new Date(span.from),
		turn,
	}));
}

/** The turn running at `at`: whose legend is the target, and until when. */
export function rotationTurnAt(
	at: Date,
	legends: readonly LegendFall[]
): RotationTurn {
	const turn = turnsOf(rotationDay(at), legends).find((t) => t.endsAt > at);
	if (!turn) {
		throw new RangeError("rotationTurnAt: not a valid date");
	}
	return turn;
}

/** The turn after `current` (the first turn of the next day after the last). */
export function rotationNextTurn(
	current: RotationTurn,
	legends: readonly LegendFall[]
): RotationTurn {
	return rotationTurnAt(current.endsAt, legends);
}

/**
 * The turns of the UTC day that holds `at`, in order, of the legends standing
 * at `at` (of all seven once none is). A legend that fell today leaves the
 * list, with the turn it had.
 */
export function rotationSchedule(
	at: Date,
	legends: readonly LegendFall[]
): RotationTurn[] {
	const turns = turnsOf(rotationDay(at), legends);
	const fallen = new Set(
		fallsBefore(legends, at.getTime() + 1).map((fall) => fall.slot)
	);
	return fallen.size < ROTATION_TURNS
		? turns.filter((turn) => !fallen.has(turn.slot))
		: turns;
}

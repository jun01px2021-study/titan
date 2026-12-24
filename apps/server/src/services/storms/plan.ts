// Where a day's Overcharge Storms go (#1973). Most start in hours with few
// people on, so a Storm gives them a reason to join; the hours come from
// Titan's own player counts (./hours.ts). No database here.
import type { StormHour } from "@hype/contracts/overcharge-storm";

export const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
export const STORM_DAY_MS = 24 * HOUR_MS;
/** Storms start on a multiple of this many minutes. */
const SLOT_MINUTES = 5;
/** The hours with the fewest people that count as quiet. */
const QUIET_HOURS = 12;
/** At least this share of a day's Storms starts in a quiet hour. */
export const QUIET_SHARE = 3 / 4;
/** The emptiest hour is this many times as likely as the busiest. */
const QUIET_WEIGHT = 6;
const TRIES = 200;

export interface Span {
	end: number;
	start: number;
}

/** "2026-12-25" of a moment, in UTC. */
export const utcDay = (at: Date | number): string =>
	new Date(at).toISOString().slice(0, 10);

export const dayStartMs = (day: string): number =>
	Date.parse(`${day}T00:00:00.000Z`);

/** Marks the quiet hours. With no difference between the hours, all are quiet. */
export function stormHours(players: readonly number[]): StormHour[] {
	const rows = Array.from({ length: 24 }, (_, hour) => ({
		hour,
		players: Math.max(0, players[hour] ?? 0),
	}));
	const flat = rows.every((row) => row.players === rows[0]?.players);
	const quiet = new Set(
		[...rows]
			.sort((a, b) => a.players - b.players || a.hour - b.hour)
			.slice(0, flat ? 24 : QUIET_HOURS)
			.map((row) => row.hour)
	);
	return rows.map((row) => ({ ...row, quiet: quiet.has(row.hour) }));
}

/** How likely each hour is: 1 for the busiest, QUIET_WEIGHT for the emptiest. */
export function hourWeights(hours: readonly StormHour[]): number[] {
	const counts = hours.map((h) => h.players);
	const most = Math.max(...counts);
	const range = most - Math.min(...counts);
	return hours.map((h) =>
		range > 0 ? 1 + ((QUIET_WEIGHT - 1) * (most - h.players)) / range : 1
	);
}

/** Whether `span` keeps `gapMs` from every placed one. */
export const keepsGap = (
	span: Span,
	placed: readonly Span[],
	gapMs: number
): boolean =>
	placed.every(
		(other) =>
			span.start >= other.end + gapMs || span.end + gapMs <= other.start
	);

function pickHour(weights: readonly number[], random: () => number): number {
	let roll = random() * weights.reduce((sum, w) => sum + w, 0);
	for (const [hour, weight] of weights.entries()) {
		roll -= weight;
		if (roll < 0) {
			return hour;
		}
	}
	return weights.length - 1;
}

export interface DayPlan {
	/** Storms to add. */
	count: number;
	/** "YYYY-MM-DD", UTC. */
	day: string;
	gapMinutes: number;
	hours: readonly StormHour[];
	minutes: number;
	/** Nothing starts before this moment. */
	notBefore: number;
	/** Storms that stay: of this day, the day before and the day after. */
	placed: readonly Span[];
	random?: () => number;
}

/** The new Storms of a day, soonest first. Fewer than asked when they do not fit. */
export function planDay(plan: DayPlan): Span[] {
	const { count, hours, minutes, notBefore, random = Math.random } = plan;
	const start = dayStartMs(plan.day);
	const gapMs = plan.gapMinutes * MINUTE_MS;
	const weights = hourWeights(hours);
	const placed = [...plan.placed];
	const added: Span[] = [];
	const fits = (at: number, quietOnly: boolean): Span | null => {
		const span = { end: at + minutes * MINUTE_MS, start: at };
		return at >= notBefore &&
			span.end <= start + STORM_DAY_MS &&
			(!quietOnly || hours[Math.floor((at - start) / HOUR_MS)]?.quiet) &&
			keepsGap(span, placed, gapMs)
			? span
			: null;
	};
	const place = (quietOnly: boolean): Span | null => {
		const table = weights.map((w, hour) =>
			quietOnly && !hours[hour]?.quiet ? 0 : w
		);
		for (let i = 0; i < TRIES; i += 1) {
			const slot = Math.floor(random() * (60 / SLOT_MINUTES));
			const span = fits(
				start +
					pickHour(table, random) * HOUR_MS +
					slot * SLOT_MINUTES * MINUTE_MS,
				quietOnly
			);
			if (span) {
				return span;
			}
		}
		// A full day: the first place that fits, from a random one on.
		const slots = STORM_DAY_MS / (SLOT_MINUTES * MINUTE_MS);
		const offset = Math.floor(random() * slots);
		for (let i = 0; i < slots; i += 1) {
			const span = fits(
				start + ((offset + i) % slots) * SLOT_MINUTES * MINUTE_MS,
				quietOnly
			);
			if (span) {
				return span;
			}
		}
		return null;
	};
	const quietCount = Math.ceil(count * QUIET_SHARE);
	for (let i = 0; i < count; i += 1) {
		const span = (i < quietCount ? place(true) : null) ?? place(false);
		if (!span) {
			break;
		}
		placed.push(span);
		added.push(span);
	}
	return added.sort((a, b) => a.start - b.start);
}

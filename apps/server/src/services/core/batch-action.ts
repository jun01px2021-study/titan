// One batch action, shared by Break the Safe tries (#1199), trading-card
// crafts (#1223) and lottery tickets (#1226): one request runs up to a capped
// number of the same action in one transaction, each unit with the single
// action's rules and cost, and stops cleanly when the balance or the supply
// runs out. The routes count a batch as one request of the single action's
// rate limit, and `idempotent()` replays a repeated request without running
// it again.
import { randomInt } from "@hype/db/lib/fair";

/**
 * Why a batch ran fewer units than asked, before any rule of its own (a won
 * safe): `balance` (the player could not pay for more) or `supply` (no more
 * codes, tickets or sets were left). `null`: every unit asked for ran.
 */
export type BatchShort = "balance" | "supply" | null;

/**
 * The size of a batch: a whole number from 1 to `max`, or the `fail` error
 * (the caller's own error class and wording).
 */
export function batchCount(
	count: number,
	max: number,
	fail: () => Error
): number {
	if (!Number.isInteger(count) || count < 1 || count > max) {
		throw fail();
	}
	return count;
}

/** Units a balance pays for at `unitCost` each (all of them when free). */
export function affordableUnits(balance: number, unitCost: number): number {
	if (unitCost <= 0) {
		return Number.POSITIVE_INFINITY;
	}
	return Math.floor(Math.max(0, balance) / unitCost);
}

/**
 * How many of `requested` units run: no more than the player can pay for
 * (`affordable`) or than are left (`available`), and why fewer ran. When both
 * cut the batch to the same size, the balance is named.
 */
export function batchTake(
	requested: number,
	limits: { affordable?: number; available?: number }
): { short: BatchShort; take: number } {
	const affordable = limits.affordable ?? Number.POSITIVE_INFINITY;
	const available = limits.available ?? Number.POSITIVE_INFINITY;
	const take = Math.max(0, Math.min(requested, affordable, available));
	if (take >= requested) {
		return { short: null, take };
	}
	return { short: available < affordable ? "supply" : "balance", take };
}

/**
 * `want` distinct random whole numbers in [from, to) that are not in `taken`
 * (crypto RNG, uniform), fewer when fewer are free. `taken` holds only
 * numbers inside the range.
 */
export function pickFree(
	from: number,
	to: number,
	taken: ReadonlySet<number>,
	want: number
): number[] {
	const free = to - from - taken.size;
	const take = Math.max(0, Math.min(want, free));
	if (free > take * 4) {
		// Mostly free: draw and redraw, cheaper than listing the range.
		const picked = new Set<number>();
		while (picked.size < take) {
			const n = randomInt(from, to);
			if (!taken.has(n)) {
				picked.add(n);
			}
		}
		return [...picked];
	}
	const pool: number[] = [];
	for (let n = from; n < to; n += 1) {
		if (!taken.has(n)) {
			pool.push(n);
		}
	}
	for (let i = 0; i < take; i += 1) {
		const j = randomInt(i, pool.length);
		[pool[i], pool[j]] = [pool[j] as number, pool[i] as number];
	}
	return pool.slice(0, take);
}

/**
 * Run `round` (one whole batch transaction) again while `retry` says the
 * error was a concurrent player taking a picked unit first, at most `rounds`
 * times in all; any other error, or the last one, is thrown.
 */
export async function withRetries<T>(
	round: () => Promise<T>,
	retry: (error: unknown) => boolean,
	rounds = 3
): Promise<T> {
	for (let n = 1; ; n += 1) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: a retry runs after the failed round
			return await round();
		} catch (error) {
			if (n >= rounds || !retry(error)) {
				throw error;
			}
		}
	}
}

/**
 * Run `step` for each unit in order (sequential writes on one transaction
 * session). Returns the step results.
 */
export async function eachInOrder<T, R>(
	units: readonly T[],
	step: (unit: T, index: number) => Promise<R>
): Promise<R[]> {
	const out: R[] = [];
	for (const [index, unit] of units.entries()) {
		// biome-ignore lint/performance/noAwaitInLoops: each unit is one charged action, in order, in the caller's transaction
		out.push(await step(unit, index));
	}
	return out;
}

/** Add up `{ key, quantity }` rows by key, first-seen order. */
export function tally<T>(
	rows: readonly T[],
	keyOf: (row: T) => string,
	quantityOf: (row: T) => number
): { quantity: number; row: T }[] {
	const byKey = new Map<string, { quantity: number; row: T }>();
	for (const row of rows) {
		const key = keyOf(row);
		const seen = byKey.get(key);
		if (seen) {
			seen.quantity += quantityOf(row);
		} else {
			byKey.set(key, { quantity: quantityOf(row), row });
		}
	}
	return [...byKey.values()];
}

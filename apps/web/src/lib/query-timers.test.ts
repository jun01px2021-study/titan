/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { sharedTimers, type TimerClock } from "./query-timers";

/** A clock that only moves when told, and counts the browser timers made. */
function fakeClock() {
	let now = 0;
	let lastId = 0;
	const timers = new Map<
		number,
		{ at: number; every?: number; run: () => void }
	>();
	const errors: unknown[] = [];
	const made = { count: 0 };
	const add = (run: () => void, ms: number, every?: number) => {
		lastId += 1;
		made.count += 1;
		timers.set(lastId, { at: now + ms, every, run });
		return lastId;
	};
	const clear = (id: number) => {
		timers.delete(id);
	};
	const clock: TimerClock = {
		clearInterval: clear,
		clearTimeout: clear,
		now: () => now,
		onError: (error) => errors.push(error),
		setInterval: (run, ms) => add(run, ms, ms),
		setTimeout: (run, ms) => add(run, ms),
	};
	/** Moves on one millisecond at a time and ends what is due. */
	const pass = (ms: number) => {
		for (const end = now + ms; now < end; ) {
			now += 1;
			for (const [id, timer] of [...timers]) {
				if (timer.at > now || !timers.has(id)) {
					continue;
				}
				if (timer.every === undefined) {
					timers.delete(id);
				} else {
					timer.at += timer.every;
				}
				timer.run();
			}
		}
	};
	return { clock, errors, made, now: () => now, pass, timers };
}

describe("shared query timers", () => {
	test("many timeouts of one moment are one browser timer, late but never early", () => {
		const fake = fakeClock();
		const timers = sharedTimers(fake.clock);
		fake.pass(7);
		const ended: number[] = [];
		for (let i = 0; i < 300; i += 1) {
			timers.setTimeout(() => ended.push(fake.now()), 30_001);
		}
		expect(fake.made.count).toBe(1);
		fake.pass(30_000);
		expect(ended).toHaveLength(0);
		fake.pass(60);
		expect(ended).toHaveLength(300);
		expect(Math.min(...ended)).toBeGreaterThanOrEqual(30_008);
		expect(fake.timers.size).toBe(0);
	});

	test("a stopped timeout does not run, and the last one stops the browser timer", () => {
		const fake = fakeClock();
		const timers = sharedTimers(fake.clock);
		const ran: string[] = [];
		const a = timers.setTimeout(() => ran.push("a"), 5000);
		const b = timers.setTimeout(() => ran.push("b"), 5000);
		timers.clearTimeout(a);
		expect(fake.timers.size).toBe(1);
		timers.clearTimeout(b);
		expect(fake.timers.size).toBe(0);
		// Twice, or nothing at all, is fine too.
		timers.clearTimeout(b);
		timers.clearTimeout(undefined);
		fake.pass(6000);
		expect(ran).toEqual([]);
	});

	test("a short wait keeps a timer of its own, with its exact time", () => {
		const fake = fakeClock();
		const timers = sharedTimers(fake.clock);
		const ended: number[] = [];
		timers.setTimeout(() => ended.push(fake.now()), 120);
		const stopped = timers.setTimeout(() => ended.push(-1), 120);
		expect(fake.made.count).toBe(2);
		timers.clearTimeout(stopped);
		fake.pass(200);
		expect(ended).toEqual([120]);
	});

	test("intervals of one length share a timer that goes on for who is left", () => {
		const fake = fakeClock();
		const timers = sharedTimers(fake.clock);
		const runs = { a: 0, b: 0, other: 0 };
		const a = timers.setInterval(() => {
			runs.a += 1;
		}, 60_000);
		const b = timers.setInterval(() => {
			runs.b += 1;
		}, 60_000);
		const other = timers.setInterval(() => {
			runs.other += 1;
		}, 15_000);
		expect(fake.made.count).toBe(2);
		fake.pass(60_000);
		timers.clearInterval(a);
		fake.pass(60_000);
		expect(runs).toEqual({ a: 1, b: 2, other: 8 });
		timers.clearInterval(b);
		timers.clearInterval(other);
		expect(fake.timers.size).toBe(0);
	});

	test("a callback may stop and start timers, and an error stops only itself", () => {
		const fake = fakeClock();
		const timers = sharedTimers(fake.clock);
		const ran: string[] = [];
		let later: number | undefined;
		timers.setTimeout(() => {
			timers.clearTimeout(later);
			timers.setTimeout(() => ran.push("again"), 2000);
			throw new Error("broken");
		}, 2000);
		later = timers.setTimeout(() => ran.push("stopped"), 2000);
		timers.setTimeout(() => ran.push("last"), 2000);
		fake.pass(2100);
		expect(ran).toEqual(["last"]);
		expect(fake.errors).toHaveLength(1);
		fake.pass(2100);
		expect(ran).toEqual(["last", "again"]);
		expect(fake.timers.size).toBe(0);
	});
});

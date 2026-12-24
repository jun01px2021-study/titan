/// <reference types="bun" />
// The amount control's numbers (#1823).
import { describe, expect, test } from "bun:test";

import {
	type Clock,
	clampAmount,
	holdStep,
	mostAffordable,
	startHold,
} from "./amount";

/** Runs the waiting timers one by one, with no real waiting. */
function handClock() {
	const waiting = new Map<number, () => void>();
	let next = 0;
	const clock: Clock = {
		clear: (id) => {
			waiting.delete(id as number);
		},
		later: (run) => {
			next += 1;
			waiting.set(next, run);
			return next;
		},
	};
	const tick = () => {
		const [first] = waiting;
		if (first) {
			waiting.delete(first[0]);
			first[1]();
		}
		return Boolean(first);
	};
	return { clock, tick };
}

describe("clampAmount", () => {
	test("keeps a whole number between the ends", () => {
		expect(clampAmount(7.9, 1, 200)).toBe(7);
		expect(clampAmount(0, 1, 200)).toBe(1);
		expect(clampAmount(1e9, 1, 200)).toBe(200);
		expect(clampAmount(Number.NaN, 1, 200)).toBe(1);
		// Nothing left to add: the smallest amount, never a limit under it.
		expect(clampAmount(5, 1, 0)).toBe(1);
	});
});

describe("mostAffordable", () => {
	test("counts whole copies, up to the limit", () => {
		expect(mostAffordable(1000, 300, 200)).toBe(3);
		expect(mostAffordable(299, 300, 200)).toBe(0);
		expect(mostAffordable(1_000_000, 1, 200)).toBe(200);
		expect(mostAffordable(0, 0, 200)).toBe(200);
	});
});

describe("startHold", () => {
	test("reaches 200 from 1 in a few seconds, then stops on its own", () => {
		const { clock, tick } = handClock();
		let amount = 1;
		const hold = startHold((size) => {
			amount = clampAmount(amount + size, 1, 200);
			return amount < 200;
		}, clock);
		let ticks = 0;
		while (tick()) {
			ticks += 1;
		}
		expect(amount).toBe(200);
		expect(ticks).toBeLessThan(45);
		expect(hold.stop()).toBe(true);
	});

	test("let go at once, it moves nothing and leaves the click to count", () => {
		const { clock, tick } = handClock();
		let steps = 0;
		const hold = startHold(() => {
			steps += 1;
			return true;
		}, clock);
		expect(hold.stop()).toBe(false);
		expect(tick()).toBe(false);
		expect(steps).toBe(0);
	});

	test("the steps only grow", () => {
		const steps = Array.from({ length: 40 }, (_, n) => holdStep(n));
		expect(steps).toEqual([...steps].sort((a, b) => a - b));
		expect(steps[0]).toBe(1);
	});
});

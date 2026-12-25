import { describe, expect, test } from "bun:test";

import { waitForLook } from "@/lib/when-judged";
import type { UsablePage } from "@/lib/when-usable";

/** A loaded page, and one 3D figure that waits on it. */
function figureOn() {
	const quiet = new Map<number, () => void>();
	const timers = new Map<number, () => void>();
	let ids = 0;
	const hold = (held: Map<number, () => void>, start: () => void) => {
		ids += 1;
		held.set(ids, start);
		return ids;
	};
	const run = (held: Map<number, () => void>) => () => {
		const all = [...held.values()];
		held.clear();
		for (const start of all) {
			start();
		}
	};
	const page: UsablePage = {
		addEventListener: () => undefined,
		cancelIdleCallback: (id) => quiet.delete(id),
		clearTimeout: (id) => timers.delete(id),
		document: { readyState: "complete" },
		removeEventListener: () => undefined,
		requestIdleCallback: (start) => hold(quiet, start),
		setTimeout: (start) => hold(timers, start),
	};
	const { deviceJudged, whenJudged } = waitForLook(page);
	let starts = 0;
	const cancel = whenJudged(() => {
		starts += 1;
	});
	return {
		cancel,
		deviceJudged,
		fallQuiet: run(quiet),
		pass: run(timers),
		starts: () => starts,
		waiting: () => quiet.size + timers.size,
	};
}

describe("whenJudged", () => {
	test("a usable page still waits for the look at the device", () => {
		const page = figureOn();
		page.fallQuiet();
		expect(page.starts()).toBe(0);
		page.deviceJudged();
		expect(page.starts()).toBe(1);
		expect(page.waiting()).toBe(0);
	});

	test("a device looked at already waits only for the page", () => {
		const page = figureOn();
		page.deviceJudged();
		expect(page.starts()).toBe(0);
		page.fallQuiet();
		expect(page.starts()).toBe(1);
	});

	test("without a look it starts after a while, once", () => {
		const page = figureOn();
		page.fallQuiet();
		page.pass();
		page.deviceJudged();
		expect(page.starts()).toBe(1);
	});

	test("called off, it never starts", () => {
		for (const usable of [false, true]) {
			const page = figureOn();
			if (usable) {
				page.fallQuiet();
			}
			page.cancel();
			page.fallQuiet();
			page.deviceJudged();
			page.pass();
			expect(page.starts()).toBe(0);
			expect(page.waiting()).toBe(0);
		}
	});
});

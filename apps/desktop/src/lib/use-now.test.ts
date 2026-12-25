import { afterEach, beforeEach, expect, jest, test } from "bun:test";

import { watchTime } from "./use-now";

const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
const before = Object.getOwnPropertyDescriptor(globalThis, "document");

function show(state: "hidden" | "visible") {
	page.visibilityState = state;
	page.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
	jest.useFakeTimers();
	page.visibilityState = "visible";
	Object.defineProperty(globalThis, "document", {
		configurable: true,
		value: page,
	});
});

afterEach(() => {
	jest.useRealTimers();
	if (before) {
		Object.defineProperty(globalThis, "document", before);
	} else {
		Reflect.deleteProperty(globalThis, "document");
	}
});

test("every time on the page ticks together, until nobody watches", () => {
	const ticks: string[] = [];
	const first = watchTime(() => ticks.push("first"));
	jest.advanceTimersByTime(10_000);
	const second = watchTime(() => ticks.push("second"));
	jest.advanceTimersByTime(20_000);
	expect(ticks).toEqual(["first", "second"]);
	first();
	jest.advanceTimersByTime(30_000);
	expect(ticks).toEqual(["first", "second", "second"]);
	second();
	jest.advanceTimersByTime(300_000);
	expect(ticks).toHaveLength(3);
});

test("nothing ticks while the launcher is hidden; back in sight it is right at once", () => {
	let ticks = 0;
	const end = watchTime(() => {
		ticks += 1;
	});
	show("hidden");
	jest.advanceTimersByTime(300_000);
	expect(ticks).toBe(0);
	show("visible");
	expect(ticks).toBe(1);
	jest.advanceTimersByTime(30_000);
	expect(ticks).toBe(2);
	end();
});

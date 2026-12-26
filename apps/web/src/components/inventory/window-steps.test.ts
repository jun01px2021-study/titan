/// <reference types="bun" />
// Back closes a window of the inventory (#2129): what each way to open and
// close one does to the history.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import { closeWindow, dismissWindow, openWindow } from "./window-steps";

const ITEM = "a".repeat(24);
const OTHER = "b".repeat(24);

interface Entry {
	state: unknown;
	url: string;
}

let entries: Entry[] = [];
let at = 0;
let back: (() => void)[] = [];
const real = Object.getOwnPropertyDescriptor(globalThis, "window");

const url = () => entries[at]?.url ?? "";
/** The browser goes back a moment after it was asked to. */
const settle = () => {
	for (const go of back.splice(0)) {
		go();
	}
};

beforeEach(() => {
	entries = [
		{ state: null, url: "/before" },
		{ state: null, url: "/inventory/me?category=Chest" },
	];
	at = 1;
	back = [];
	let onPop: (() => void) | undefined;
	Object.defineProperty(globalThis, "window", {
		configurable: true,
		value: {
			addEventListener: (_: string, run: () => void) => {
				onPop = run;
			},
			history: {
				go: (by: number) =>
					back.push(() => {
						at += by;
						onPop?.();
					}),
				pushState: (state: unknown, _: string, next: string) => {
					entries = [...entries.slice(0, at + 1), { state, url: next }];
					at += 1;
				},
				replaceState: (state: unknown, _: string, next: string) => {
					entries[at] = { state, url: next };
				},
				get state() {
					return entries[at]?.state;
				},
			},
			get location() {
				return new URL(url(), "https://titan.tf");
			},
		},
	});
});

afterEach(() => {
	if (real) {
		Object.defineProperty(globalThis, "window", real);
	} else {
		Reflect.deleteProperty(globalThis, "window");
	}
});

describe("the windows of the inventory in its history", () => {
	test("an opened item is one step, and closing it goes back that step", () => {
		openWindow("inspect", ITEM);
		expect(url()).toBe(`/inventory/me?category=Chest&inspect=${ITEM}`);
		expect(at).toBe(2);
		dismissWindow("inspect");
		settle();
		expect(url()).toBe("/inventory/me?category=Chest");
		expect(at).toBe(1);
	});

	test("a second Escape before the page went back does nothing", () => {
		openWindow("inspect", ITEM);
		dismissWindow("inspect");
		dismissWindow("inspect");
		settle();
		expect(at).toBe(1);
	});

	test("an item opened from its copies closes back to them", () => {
		openWindow("copies", OTHER);
		openWindow("inspect", ITEM);
		dismissWindow("inspect");
		settle();
		expect(url()).toBe(`/inventory/me?category=Chest&copies=${OTHER}`);
		dismissWindow("copies");
		settle();
		expect(at).toBe(1);
	});

	test("a sold copy leaves the copies open, and they still close in one go", () => {
		openWindow("copies", OTHER);
		openWindow("inspect", ITEM);
		closeWindow("inspect");
		expect(url()).toBe(`/inventory/me?category=Chest&copies=${OTHER}`);
		dismissWindow("copies");
		settle();
		expect(url()).toBe("/inventory/me?category=Chest");
		expect(at).toBe(1);
	});

	test("the next item takes the step a sold one left", () => {
		openWindow("inspect", ITEM);
		closeWindow("inspect");
		openWindow("inspect", OTHER);
		expect(at).toBe(2);
		dismissWindow("inspect");
		settle();
		expect(at).toBe(1);
	});

	test("a window the page was opened with closes in place", () => {
		entries[at] = { state: null, url: `/inventory/me?inspect=${ITEM}` };
		dismissWindow("inspect");
		settle();
		expect(url()).toBe("/inventory/me");
		expect(at).toBe(1);
	});
});

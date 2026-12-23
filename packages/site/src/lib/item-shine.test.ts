import { afterEach, expect, test } from "bun:test";

import { shineRef } from "./item-shine";

const real = globalThis.IntersectionObserver;
afterEach(() => {
	globalThis.IntersectionObserver = real;
});

test("only Titanium shines", () => {
	expect(shineRef("titanium")).toBeFunction();
	expect(shineRef("Titanium")).toBeFunction();
	for (const quality of ["common", "mythic", "exotic", "lost"]) {
		expect(shineRef(quality)).toBeUndefined();
	}
});

test("a tile shines while it is on screen and is let go when it leaves", () => {
	const watched = new Set<unknown>();
	let tell: (entries: unknown[]) => void = () => undefined;
	class FakeObserver {
		constructor(callback: (entries: unknown[]) => void) {
			tell = callback;
		}
		observe(seen: unknown) {
			watched.add(seen);
		}
		unobserve(seen: unknown) {
			watched.delete(seen);
		}
	}
	globalThis.IntersectionObserver =
		FakeObserver as unknown as typeof IntersectionObserver;
	const marks = new Set<string>();
	const tile = {
		toggleAttribute: (name: string, on: boolean) =>
			on ? marks.add(name) : marks.delete(name),
	} as unknown as Element;

	const letGo = shineRef("titanium")?.(tile);
	expect(watched.has(tile)).toBe(true);
	tell([{ isIntersecting: true, target: tile }]);
	expect(marks.has("data-shine")).toBe(true);
	tell([{ isIntersecting: false, target: tile }]);
	expect(marks.has("data-shine")).toBe(false);
	letGo?.();
	expect(watched.has(tile)).toBe(false);
});

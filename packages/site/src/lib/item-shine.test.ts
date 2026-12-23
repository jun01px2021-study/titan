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
	const vars = new Map<string, string>();
	const heard = new Map<string, (event: unknown) => void>();
	const tile = {
		addEventListener: (name: string, does: (event: unknown) => void) =>
			heard.set(name, does),
		getBoundingClientRect: () => ({
			height: 100,
			left: 50,
			top: 20,
			width: 200,
		}),
		removeEventListener: (name: string) => heard.delete(name),
		style: {
			removeProperty: (name: string) => vars.delete(name),
			setProperty: (name: string, value: string) => vars.set(name, value),
		},
		toggleAttribute: (name: string, on: boolean) =>
			on ? marks.add(name) : marks.delete(name),
	} as unknown as HTMLElement;

	const letGo = shineRef("titanium")?.(tile);
	expect(watched.has(tile)).toBe(true);
	tell([{ isIntersecting: true, target: tile }]);
	expect(marks.has("data-shine")).toBe(true);
	tell([{ isIntersecting: false, target: tile }]);
	expect(marks.has("data-shine")).toBe(false);

	// A pace of its own, so the tiles of a page are not in step.
	expect(Number.parseFloat(vars.get("--shine-wait") ?? "")).toBeWithin(0, 7.1);
	expect(Number.parseFloat(vars.get("--shine-every") ?? "")).toBeWithin(
		11,
		16.1
	);

	// The light at rest follows a mouse, not a finger, and goes back after.
	const at = { clientX: 100, clientY: 95, currentTarget: tile };
	heard.get("pointermove")?.({ ...at, pointerType: "touch" });
	expect(vars.has("--shine-x")).toBe(false);
	heard.get("pointermove")?.({ ...at, pointerType: "mouse" });
	expect(vars.get("--shine-x")).toBe("25%");
	expect(vars.get("--shine-y")).toBe("75%");
	heard.get("pointerleave")?.(at);
	expect(vars.has("--shine-x")).toBe(false);

	letGo?.();
	expect(watched.has(tile)).toBe(false);
	expect(heard.size).toBe(0);
});

/// <reference types="bun" />

// #1925: a coin in a list turns while the mouse is on its tile, and only then.

import { describe, expect, test } from "bun:test";

import { hoverHost, whileHovered } from "./coin-hover";

/** A tile that counts how often its coin started and stopped. */
function tile() {
	const target = new EventTarget();
	const seen = { started: 0, stopped: 0 };
	const cleanUp = whileHovered(target, () => {
		seen.started += 1;
		return () => {
			seen.stopped += 1;
		};
	});
	const send = (type: string, pointerType = "mouse") =>
		target.dispatchEvent(Object.assign(new Event(type), { pointerType }));
	return { cleanUp, seen, send };
}

describe("a coin in a list", () => {
	test("stands still until the mouse comes", () => {
		expect(tile().seen).toEqual({ started: 0, stopped: 0 });
	});

	test("turns while the mouse is on its tile", () => {
		const { seen, send } = tile();
		send("pointerenter");
		expect(seen).toEqual({ started: 1, stopped: 0 });
		send("pointerleave");
		expect(seen).toEqual({ started: 1, stopped: 1 });
		send("pointerenter");
		expect(seen).toEqual({ started: 2, stopped: 1 });
	});

	test("starts once for two pointers", () => {
		const { seen, send } = tile();
		send("pointerenter");
		send("pointerenter", "pen");
		expect(seen.started).toBe(1);
	});

	test("does not start for a finger", () => {
		const { seen, send } = tile();
		send("pointerenter", "touch");
		send("pointerleave", "touch");
		expect(seen).toEqual({ started: 0, stopped: 0 });
	});

	test("stops when its tile goes away, and stays stopped", () => {
		const { cleanUp, seen, send } = tile();
		send("pointerenter");
		cleanUp();
		expect(seen).toEqual({ started: 1, stopped: 1 });
		send("pointerenter");
		expect(seen.started).toBe(1);
	});
});

describe("what the mouse has to be on", () => {
	/** A coin inside the things these selectors find. */
	const coinIn = (around: Record<string, string>) =>
		({
			closest: (selector: string) => around[selector] ?? null,
			parentElement: "the box around it",
		}) as unknown as Element;
	const host = (around: Record<string, string>) =>
		hoverHost(coinIn(around)) as unknown as string;

	test("is the link or button first, then the tile, then the box", () => {
		const press = { "a[href], button": "the card" };
		const frame = { "[data-quality]": "the tile" };
		expect(host({ ...press, ...frame })).toBe("the card");
		expect(host(frame)).toBe("the tile");
		expect(host({})).toBe("the box around it");
	});
});

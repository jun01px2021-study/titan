/// <reference types="bun" />
// A pressed wallet card always travels to its place, also when the browser
// stamps the first frame before the press was handled (#999).
import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import { PocketSprings } from "./pocket-springs";

const FRAME_MS = 1000 / 60;
/** Two seconds of frames: far longer than a card takes to settle. */
const MOST_FRAMES = 120;

const realRequest = globalThis.requestAnimationFrame;
const realCancel = globalThis.cancelAnimationFrame;
let waiting: FrameRequestCallback | null = null;

beforeEach(() => {
	waiting = null;
	globalThis.requestAnimationFrame = (callback) => {
		waiting = callback;
		return 1;
	};
	globalThis.cancelAnimationFrame = () => {
		waiting = null;
	};
});

afterEach(() => {
	globalThis.requestAnimationFrame = realRequest;
	globalThis.cancelAnimationFrame = realCancel;
});

/** Plays frames, the first stamped `offset` ms from now, until all is still. */
function play(offset: number): number {
	let now = performance.now() + offset;
	let frames = 0;
	while (waiting && frames < MOST_FRAMES) {
		const callback = waiting;
		waiting = null;
		callback(now);
		now += FRAME_MS;
		frames += 1;
	}
	return frames;
}

describe("PocketSprings", () => {
	for (const offset of [-12, 0, FRAME_MS]) {
		test(`the cards under an open one move down, first frame at ${Math.round(offset)} ms`, () => {
			const springs = new PocketSprings();
			springs.card(0, null);
			springs.card(1, null);
			springs.aim([0, 120], 120);
			const frames = play(offset);
			expect(springs.offsetOf(0)).toBe(0);
			expect(springs.offsetOf(1)).toBe(120);
			expect(frames).toBeGreaterThan(5);
			expect(frames).toBeLessThan(MOST_FRAMES);
		});
	}
});

/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import {
	COLORS,
	Fireworks,
	LIMITS,
	SHOWS,
	type Stage,
	showPlan,
} from "@/lib/fireworks";

/** The same "random" numbers on every run. */
function seeded(start = 7) {
	let state = start;
	return () => {
		state = (state * 16_807) % 2_147_483_647;
		return state / 2_147_483_647;
	};
}

const DESKTOP: Stage = { height: 900, phone: false, width: 1440 };
const PHONE: Stage = { height: 800, phone: true, width: 390 };
const FRAME = 1000 / 60;

/** Plays a show to its end; the most particles alive and the time it took. */
function play(own: boolean, stage: Stage) {
	const random = seeded();
	const show = new Fireworks(stage, showPlan(own, stage.phone, random), random);
	let ms = 0;
	let paper = 0;
	let sparks = 0;
	while (!show.over && ms < 120_000) {
		show.step(FRAME);
		ms += FRAME;
		paper = Math.max(paper, show.alive.paper);
		sparks = Math.max(sparks, show.alive.sparks);
	}
	return { ms, over: show.over, paper, sparks };
}

describe("showPlan", () => {
	test("starts at once, in order, and ends by the show's length", () => {
		for (const own of [true, false]) {
			const cues = showPlan(own, false, seeded());
			const times = cues.map(({ at }) => at);
			expect(times[0]).toBe(0);
			expect(times).toEqual([...times].sort((a, b) => a - b));
			const { length } = own ? SHOWS.own : SHOWS.other;
			expect(times.at(-1) ?? 0).toBeLessThan(length);
		}
	});

	test("keeps every shell in the window, in two colours of the palette", () => {
		for (const cue of showPlan(true, false, seeded())) {
			if (cue.kind === "shell") {
				expect(cue.x).toBeGreaterThan(0);
				expect(cue.x).toBeLessThan(1);
				expect(cue.y).toBeGreaterThan(0);
				expect(cue.y).toBeLessThan(0.5);
				expect(cue.color).toBeLessThan(COLORS);
				expect(cue.second).toBeLessThan(COLORS);
				expect(cue.second).not.toBe(cue.color);
			}
		}
	});

	test("is bigger at the visitor's own midnight and smaller on a phone", () => {
		const own = showPlan(true, false, seeded()).length;
		expect(own).toBeGreaterThan(showPlan(false, false, seeded()).length);
		expect(own).toBeGreaterThan(showPlan(true, true, seeded()).length);
	});
});

describe("Fireworks", () => {
	test("both shows end, within the limits of the device", () => {
		for (const stage of [DESKTOP, PHONE]) {
			const limit = LIMITS[stage.phone ? "phone" : "desktop"];
			for (const own of [true, false]) {
				const played = play(own, stage);
				const { length } = own ? SHOWS.own : SHOWS.other;
				expect(played.over).toBe(true);
				expect(played.ms).toBeGreaterThan(length - 1000);
				expect(played.ms).toBeLessThan(length + 12_000);
				expect(played.sparks).toBeGreaterThan(0);
				expect(played.sparks).toBeLessThanOrEqual(limit.sparks);
				expect(played.paper).toBeGreaterThan(0);
				expect(played.paper).toBeLessThanOrEqual(limit.paper);
			}
		}
	});

	test("a long gap between frames does not skip the show", () => {
		const random = seeded();
		const show = new Fireworks(DESKTOP, showPlan(false, false, random), random);
		show.step(60_000);
		expect(show.over).toBe(false);
		expect(show.alive.sparks).toBe(0); // the first rockets still climb
	});

	test("nothing to show is over at once", () => {
		expect(new Fireworks(DESKTOP, []).over).toBe(true);
	});
});

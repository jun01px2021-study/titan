/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { RHYTHM_LEAD_MS, scoreRhythm } from "@hype/contracts/rhythm-rules";

import {
	COUNT_IN,
	laneOf,
	pressCounts,
	rhythmRun,
	rhythmTrack,
	usualOffset,
} from "./rhythm-run";

const SONG = {
	bpm: 120,
	notes: [
		{ at: 4000, lane: 0 },
		{ at: 4500, lane: 1 },
		{ at: 5000, lane: 2 },
		{ at: 5500, lane: 3 },
	],
};

describe("the keys", () => {
	test("letters and arrows are the lanes from left to right", () => {
		const lanes = ["d", "F", "j", "K"].map((key) => laneOf({ code: "", key }));
		expect(lanes).toEqual([0, 1, 2, 3]);
		const arrows = ["Left", "Down", "Up", "Right"].map((way) =>
			laneOf({ code: `Arrow${way}`, key: `Arrow${way}` })
		);
		expect(arrows).toEqual([0, 1, 2, 3]);
		expect(laneOf({ code: "KeyA", key: "a" })).toBeNull();
	});

	test("warming up before the first note does not count", () => {
		expect(pressCounts(1000)).toBe(false);
		expect(pressCounts(RHYTHM_LEAD_MS - 90)).toBe(true);
	});
});

describe("a round while it runs", () => {
	const presses = [
		{ at: 4010, lane: 0 },
		{ at: 4430, lane: 1 },
		{ at: 4700, lane: 0 },
		{ at: 5490, lane: 3 },
	];

	test("each press shows what it was worth", () => {
		const run = rhythmRun(SONG);
		expect(presses.map((one) => run.press(one))).toEqual([
			"perfect",
			"good",
			"missed",
			"perfect",
		]);
		expect(run.isHit(0)).toBe(true);
		expect(run.isHit(2)).toBe(false);
		expect(run.tally().streak).toBe(1);
	});

	test("it counts what the server counts", () => {
		const run = rhythmRun(SONG);
		for (const one of presses) {
			run.press(one);
		}
		const { extra, good, missed, perfect } = scoreRhythm(SONG.notes, presses);
		expect(run.pass(9000)).toMatchObject({ extra, good, missed, perfect });
	});

	test("it goes on after a reload", () => {
		const whole = rhythmRun(SONG);
		for (const one of presses) {
			whole.press(one);
		}
		const again = rhythmRun(SONG, presses.slice(0, 2));
		for (const one of presses.slice(2)) {
			again.press(one);
		}
		expect(again.tally()).toEqual(whole.tally());
	});
});

describe("the sounds", () => {
	test("a count, then every note with its own sound", () => {
		const track = rhythmTrack(SONG);
		const before = track.filter(({ at }) => at < RHYTHM_LEAD_MS);
		expect(before).toHaveLength(COUNT_IN);
		for (const { at } of SONG.notes) {
			expect(track.some((one) => one.at === at && one.volume === 0.9)).toBe(
				true
			);
		}
		const times = track.map(({ at }) => at);
		expect(times).toEqual([...times].sort((a, b) => a - b));
	});
});

test("the usual offset is the middle one, without the missed notes", () => {
	expect(usualOffset([30, null, 10, 20])).toBe(20);
	expect(usualOffset([null])).toBeNull();
});

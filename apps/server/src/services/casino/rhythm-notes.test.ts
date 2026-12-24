// The notes of Hold the Beat (#210): playable in every round, never the same.
import { describe, expect, test } from "bun:test";

import {
	byRhythmTime,
	RHYTHM_LANE_GAP_MS,
	RHYTHM_LEAD_MS,
	RHYTHM_MAX_PRESSES,
	RHYTHM_ROUND_MS,
	scoreRhythm,
} from "@hype/contracts/rhythm-rules";

import {
	makeRhythmNotes,
	packRhythm,
	RHYTHM_TEMPOS,
	unpackRhythm,
} from "./rhythm-notes";

const rounds = Array.from({ length: 300 }, () => makeRhythmNotes());

describe("the notes of a round", () => {
	test("all lie in the time of the round, sorted, in whole milliseconds", () => {
		for (const { notes } of rounds) {
			expect(notes[0]?.at).toBe(RHYTHM_LEAD_MS);
			expect(notes.at(-1)?.at).toBeLessThan(RHYTHM_ROUND_MS - 90);
			expect(notes.every(({ at }) => Number.isInteger(at))).toBe(true);
			expect([...notes].sort(byRhythmTime)).toEqual(notes);
			expect(notes.length).toBeGreaterThan(70);
			expect(notes.length).toBeLessThan(150);
		}
	});

	test("one lane never has two notes that one press could hit", () => {
		for (const { notes } of rounds) {
			for (let lane = 0; lane < 4; lane += 1) {
				const times = notes.filter((n) => n.lane === lane).map((n) => n.at);
				const gaps = times.slice(1).map((at, i) => at - (times[i] ?? 0));
				expect(times.length).toBeGreaterThan(0);
				expect(Math.min(...gaps)).toBeGreaterThanOrEqual(RHYTHM_LANE_GAP_MS);
			}
		}
	});

	test("never more than two at once", () => {
		for (const { notes } of rounds) {
			const together = new Map<number, number>();
			for (const { at } of notes) {
				together.set(at, (together.get(at) ?? 0) + 1);
			}
			expect(Math.max(...together.values())).toBeLessThanOrEqual(2);
		}
	});

	test("the distance of two notes is no whole number of screen frames", () => {
		for (const bpm of RHYTHM_TEMPOS) {
			const frames = (30_000 / bpm) * (60 / 1000);
			expect(Math.abs(frames - Math.round(frames))).toBeGreaterThan(0.05);
		}
	});

	test("two rounds are different", () => {
		expect(new Set(rounds.map((r) => JSON.stringify(r))).size).toBe(300);
	});

	test("so many presses that the server reads no more score nothing", () => {
		for (const { notes } of rounds) {
			const extra = Array.from(
				{ length: RHYTHM_MAX_PRESSES - notes.length },
				(_, i) => ({ at: i, lane: i % 4 })
			);
			expect(scoreRhythm(notes, [...notes, ...extra]).score).toBeLessThan(600);
		}
	});

	test("stored and read back they are the same", () => {
		const { notes } = makeRhythmNotes();
		expect(notes.map(packRhythm).map(unpackRhythm)).toEqual(notes);
	});
});

import { describe, expect, test } from "bun:test";
import { replaySleigh, resultOf } from "@hype/contracts/sleigh-replay";
import { SLEIGH, SLEIGH_LIMITS } from "@hype/contracts/sleigh-rules";

import {
	advance,
	aimAtSpot,
	isShown,
	movesOf,
	newFlight,
	toss,
} from "./sleigh-loop";

/** A player who wanders about and throws a lot, with uneven frames. */
function fly(seed: number, frames: number) {
	const flight = newFlight(seed);
	for (let frame = 0; frame < frames; frame += 1) {
		if (frame % 3 === 0) {
			aimAtSpot(flight, Math.sin(frame / 40) * 7, 4 + Math.cos(frame / 25) * 3);
		}
		flight.keys.x = frame % 400 > 340 ? 1 : 0;
		if (frame % 37 === 0) {
			toss(flight, frame % 74 === 0 ? "coal" : "present");
		}
		advance(flight, 0.008 + (frame % 5) * 0.006);
	}
	return flight;
}

describe("a flight in the browser", () => {
	test("the server's replay of its moves counts the same", () => {
		for (const seed of [3, 77, 2046]) {
			const flight = fly(seed, 9000);
			const replay = replaySleigh(seed, movesOf(flight));
			expect(replay).toMatchObject({ ok: true, ...resultOf(flight.game) });
		}
	});

	test("never writes down more than the server takes", () => {
		const flight = fly(5, 12_000);
		expect(flight.steers.length).toBeLessThanOrEqual(
			SLEIGH_LIMITS.maxSteers * 3
		);
	});

	test("a long gap between two frames is a pause", () => {
		const flight = newFlight(1);
		advance(flight, 60);
		expect(flight.game.tick).toBeLessThanOrEqual(0.1 * SLEIGH.rate);
	});

	test("the end is shown for a moment before the result", () => {
		const flight = newFlight(1, true);
		for (let i = 0; i < 20_000 && flight.game.phase !== "over"; i += 1) {
			advance(flight, 1 / 60);
		}
		expect(flight.game.phase).toBe("over");
		expect(isShown(flight)).toBe(false);
		for (let i = 0; i < 400; i += 1) {
			advance(flight, 1 / 60);
		}
		expect(isShown(flight)).toBe(true);
	});

	test("keeps what happened between two frames", () => {
		const flight = newFlight(9);
		advance(flight, 0.2);
		expect(toss(flight, "present")).toBe(true);
		const { events } = advance(flight, 0.05);
		expect(events.some(({ kind }) => kind === "drop")).toBe(true);
	});
});

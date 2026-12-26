// The clock of active play (#1608, #2001): never twice for the same second.
import { describe, expect, test } from "bun:test";

import { countPlay } from "./play-clock";

const at = (seconds: number) => new Date(1_800_000_000_000 + seconds * 1000);
const START = { seconds: 0, until: 0 };

describe("countPlay", () => {
	test("adds the active seconds of a report", () => {
		const clock = countPlay(START, {
			active: 45,
			now: at(60),
			window: { from: at(0), to: at(60) },
		});
		expect(clock).toEqual({ seconds: 45, until: at(60).getTime() });
	});

	test("the same time in a second report counts only what is new", () => {
		const first = countPlay(START, {
			active: 60,
			now: at(60),
			window: { from: at(0), to: at(60) },
		});
		const again = countPlay(first, {
			active: 60,
			now: at(60),
			window: { from: at(0), to: at(60) },
		});
		expect(again).toEqual(first);
		const more = countPlay(first, {
			active: 90,
			now: at(90),
			window: { from: at(0), to: at(90) },
		});
		expect(more.seconds).toBe(90);
	});

	test("time that has not passed yet counts nothing", () => {
		const clock = countPlay(START, {
			active: 600,
			now: at(30),
			window: { from: at(0), to: at(600) },
		});
		expect(clock).toEqual({ seconds: 30, until: at(30).getTime() });
	});

	test("an old report does not turn the clock back", () => {
		const late = countPlay(
			{ seconds: 5, until: at(100).getTime() },
			{ active: 60, now: at(120), window: { from: at(0), to: at(60) } }
		);
		expect(late).toEqual({ seconds: 5, until: at(100).getTime() });
	});
});

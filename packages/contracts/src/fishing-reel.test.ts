import { describe, expect, test } from "bun:test";

import {
	mayToggle,
	REEL,
	type ReelSetup,
	reelLimit,
	reelReplay,
	reelRuns,
	reelStart,
	reelStep,
} from "./fishing-reel";

const setup = (over: Partial<ReelSetup> = {}): ReelSetup => ({
	calm: false,
	pull: 2,
	seed: 20_261_202,
	...over,
});

/**
 * Plays like a person: sees the line `lag` ticks late, lets go when it gets
 * tight or the catch runs, reels when it is loose again.
 */
function person(fight: ReelSetup, lag = 6): number[] {
	const runs = reelRuns(fight);
	const seen = [reelStart()];
	const toggles: number[] = [];
	let state = reelStart();
	while (!state.end) {
		const view = seen.at(-lag) ?? reelStart();
		let want = state.held;
		if (view.tension > (view.running ? 60 : 78)) {
			want = false;
		} else if (view.tension < 42) {
			want = true;
		}
		const change = want !== state.held && mayToggle(toggles, state.tick + 1);
		if (change) {
			toggles.push(state.tick + 1);
		}
		state = reelStep(fight, runs, state, change ? want : state.held);
		seen.push(state);
	}
	return toggles;
}

describe("the fight", () => {
	test("the same seed runs the same way, another seed does not", () => {
		expect(reelRuns(setup())).toEqual(reelRuns(setup()));
		expect(reelRuns(setup({ seed: 5 }))).not.toEqual(reelRuns(setup()));
		expect(reelRuns(setup())).toHaveLength(reelLimit(false) + 1);
		expect(reelRuns(setup())[1]).toBe(false);
	});

	test("holding on all the way snaps the line", () => {
		for (let seed = 1; seed < 40; seed += 1) {
			expect(reelReplay(setup({ seed }), [1])?.end).toBe("snapped");
		}
	});

	test("doing nothing lets it slip off", () => {
		const end = reelReplay(setup(), []);
		expect(end?.end).toBe("slipped");
		expect(end?.tick).toBeGreaterThan(REEL.slackTicks);
	});

	test("a person who watches the line lands every kind in 5 to 24 s", () => {
		for (let pull = 1; pull <= 5; pull += 1) {
			for (let seed = 1; seed <= 20; seed += 1) {
				const fight = setup({ pull, seed: seed * 7_919_993 });
				const end = reelReplay(fight, person(fight));
				expect(end?.end).toBe("landed");
				expect(end?.tick).toBeGreaterThan(100);
			}
		}
	});

	test("a calm line gives a slow hand time", () => {
		for (let seed = 1; seed <= 20; seed += 1) {
			const fight = setup({ calm: true, pull: 3, seed: seed * 7_919_993 });
			expect(reelReplay(fight, person(fight, 14))?.end).toBe("landed");
		}
	});
});

describe("what a hand can do", () => {
	test("one change a tick, in order", () => {
		expect(mayToggle([], 1)).toBe(true);
		expect(mayToggle([], 0)).toBe(false);
		expect(mayToggle([10], 10)).toBe(false);
		expect(mayToggle([10], 9)).toBe(false);
		expect(reelReplay(setup(), [30, 20])).toBeNull();
	});

	test("not faster than the limit in any second", () => {
		const fast = Array.from({ length: REEL.togglesPerSecond }, (_, i) => i + 1);
		expect(mayToggle(fast, 17)).toBe(false);
		expect(mayToggle(fast, 21)).toBe(true);
		expect(reelReplay(setup(), [...fast, 17])).toBeNull();
	});

	test("nothing may be pressed after the end", () => {
		const end = reelReplay(setup(), []);
		expect(reelReplay(setup(), [(end?.tick ?? 0) + 1])).toBeNull();
	});
});

import { describe, expect, test } from "bun:test";
import {
	digitsOf,
	explodedClips,
	lockedClips,
	REST,
	respawnClips,
	STEP,
	spinClips,
	TAU,
	Timeline,
	turnTo,
	unlockedClips,
	wheelClip,
} from "./motion";

/** Which digit sits under the marker at a dial angle. */
const digitAt = (angle: number) => ((Math.round(angle / STEP) % 10) + 10) % 10;

describe("safe dial", () => {
	test("codes become four digits", () => {
		expect(digitsOf(42)).toEqual([0, 0, 4, 2]);
		expect(digitsOf(9999)).toEqual([9, 9, 9, 9]);
		expect(digitsOf(0)).toEqual([0, 0, 0, 0]);
	});

	test("each turn stops on its digit and goes the asked way", () => {
		for (const digit of [0, 3, 7, 9]) {
			const right = turnTo(1.2, digit, -1);
			expect(right).toBeLessThan(1.2);
			expect(digitAt(right)).toBe(digit);
			const left = turnTo(1.2, digit, 1);
			expect(left).toBeGreaterThan(1.2);
			expect(digitAt(left)).toBe(digit);
		}
	});

	test("the same digit again still takes a full turn", () => {
		expect(turnTo(3 * STEP, 3, 1)).toBeCloseTo(3 * STEP + TAU);
	});

	test("a spin alternates right, left, right, left and ends on the code", () => {
		const { clips, end } = spinClips(4719, 0, 0);
		expect(clips.map((c) => digitAt(c.to))).toEqual([4, 7, 1, 9]);
		let from = 0;
		clips.forEach((clip, i) => {
			const moved = clip.to - from;
			expect(Math.sign(moved)).toBe(i % 2 === 0 ? -1 : 1);
			from = clip.to;
		});
		// The first turn passes a full turn, like a real lock.
		expect(Math.abs(clips[0]?.to ?? 0)).toBeGreaterThan(TAU);
		expect(end).toBeGreaterThan(1);
		expect(end).toBeLessThan(3);
	});
});

describe("a wheel turned while entering a code", () => {
	test("the dial stops on the new digit, right and left in turn", () => {
		for (const [wheel, digit] of [4, 7, 1, 5].entries()) {
			const clip = wheelClip(digit, wheel, 0, 2);
			expect(digitAt(clip.to)).toBe(digit);
			expect(clip.at).toBe(2);
			expect(clip.dur).toBeLessThanOrEqual(0.4);
			if (digit !== 1) {
				expect(Math.sign(clip.to)).toBe(wheel % 2 === 0 ? -1 : 1);
			}
		}
	});

	test("the digit next door is one notch away on every wheel", () => {
		for (const wheel of [0, 1, 2, 3]) {
			expect(wheelClip(4, wheel, 3 * STEP, 0).to).toBeCloseTo(4 * STEP);
			expect(wheelClip(2, wheel, 3 * STEP, 0).to).toBeCloseTo(2 * STEP);
			expect(wheelClip(9, wheel, 0, 0).to).toBeCloseTo(-STEP);
		}
	});

	test("a digit typed during a turn takes over from where the dial is", () => {
		const timeline = new Timeline();
		timeline.add([wheelClip(5, 0, 0, 0)]);
		const { dial } = timeline.update(0.05);
		expect(dial).toBeLessThan(0);
		timeline.drop("dial");
		timeline.add([wheelClip(8, 1, dial, 0.05)]);
		expect(digitAt(timeline.update(1).dial)).toBe(8);
	});

	test("dropping one value leaves the others moving", () => {
		const timeline = new Timeline();
		timeline.add(lockedClips(0));
		timeline.drop("handle");
		const pose = timeline.update(0.1);
		expect(pose.handle).toBe(0);
		expect(pose.ledRed).toBe(1);
	});
});

describe("safe timeline", () => {
	test("plays a spin to its last digit", () => {
		const timeline = new Timeline();
		const { clips, end } = spinClips(1234, 0, 0);
		timeline.add(clips);
		expect(timeline.busy(end - 0.1)).toBe(true);
		const pose = timeline.update(end + 0.01);
		expect(digitAt(pose.dial)).toBe(4);
		expect(timeline.busy(end + 0.01)).toBe(false);
	});

	test("a wrong code leaves the safe shut and the handle back home", () => {
		const timeline = new Timeline();
		timeline.add(lockedClips(0));
		const mid = timeline.update(0.1);
		expect(mid.handle).toBeGreaterThan(0.2);
		const pose = timeline.update(3);
		expect(pose.handle).toBeCloseTo(0, 2);
		expect(pose.door).toBe(0);
		expect(pose.ledRed).toBeCloseTo(0);
	});

	test("the right code opens the door, then a new safe arrives shut", () => {
		const timeline = new Timeline();
		const { clips, open } = unlockedClips(0);
		timeline.add(clips);
		const opened = timeline.update(open + 1);
		expect(opened.bolts).toBe(1);
		expect(opened.door).toBeCloseTo(1, 1);
		expect(opened.inner).toBe(1);
		const later = timeline.update(30);
		expect(later).toEqual({ ...REST });
	});

	test("reduced motion keeps the states but drops shake, glow and smoke", () => {
		const timeline = new Timeline(true);
		timeline.add(explodedClips(0));
		const pose = timeline.update(0.01);
		expect(pose.shake).toBe(0);
		expect(pose.flash).toBe(0);
		expect(pose.smoke).toBe(0);
		expect(pose.ledRed).toBe(1);
	});

	// The stage stops drawing once the timeline is not busy (stage.ts).
	test("reduced motion is at rest once a new safe stands", () => {
		const timeline = new Timeline(true);
		expect(timeline.busy(0)).toBe(false);
		timeline.add(respawnClips(0));
		expect(timeline.busy(0.1)).toBe(true);
		expect(timeline.update(0.4)).toEqual({ ...REST });
		expect(timeline.busy(0.4)).toBe(false);
	});
});

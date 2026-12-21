import { describe, expect, test } from "bun:test";

import {
	easeOutBack,
	giftPose,
	ramp,
	rewardClock,
	rewardPose,
	riseDelay,
	samePose,
	TIMING,
	waitingShake,
} from "./timeline";

const LATE = 10;

describe("ramp and easing", () => {
	test("ramp clamps to 0 and 1", () => {
		expect(ramp(-1, 0, 1)).toBe(0);
		expect(ramp(0.5, 0, 1)).toBe(0.5);
		expect(ramp(3, 0, 1)).toBe(1);
		expect(ramp(1, 1, 0)).toBe(1);
		expect(ramp(0.9, 1, 0)).toBe(0);
	});

	test("easeOutBack starts at 0, overshoots, ends at 1", () => {
		expect(easeOutBack(0)).toBeCloseTo(0);
		expect(easeOutBack(0.7)).toBeGreaterThan(1);
		expect(easeOutBack(1)).toBeCloseTo(1);
	});
});

describe("waitingShake", () => {
	const { every, first, length } = TIMING.wait;

	test("still before the first shake and between shakes", () => {
		expect(waitingShake(0)).toEqual({ hop: 0, tilt: 0 });
		expect(waitingShake(first + length + 0.1)).toEqual({ hop: 0, tilt: 0 });
	});

	test("moves during a shake, again every few seconds", () => {
		const during = waitingShake(first + length * 0.3);
		expect(Math.abs(during.tilt) + during.hop).toBeGreaterThan(0);
		const next = waitingShake(first + every + length * 0.3);
		expect(next.tilt).toBeCloseTo(during.tilt);
		expect(next.hop).toBeCloseTo(during.hop);
	});
});

describe("giftPose", () => {
	test("idle stands at rest", () => {
		expect(giftPose("idle", LATE, false)).toEqual({
			bowOff: 0,
			glow: 0,
			hop: 0,
			lidOpen: 0,
			ribbonOff: 0,
			tilt: 0,
			twist: 0,
		});
	});

	test("untie takes the bow and ribbon off, lid stays", () => {
		const start = giftPose("untie", 0, false);
		expect(start.bowOff).toBe(0);
		expect(start.ribbonOff).toBe(0);
		const end = giftPose("untie", TIMING.untie, false);
		expect(end.bowOff).toBe(1);
		expect(end.ribbonOff).toBe(1);
		expect(end.lidOpen).toBe(0);
	});

	test("open lifts the lid and lights the box", () => {
		const start = giftPose("open", 0, false);
		expect(start.ribbonOff).toBe(1);
		expect(start.lidOpen).toBe(0);
		const end = giftPose("open", LATE, false);
		expect(end.lidOpen).toBe(1);
		expect(end.glow).toBeCloseTo(1);
	});

	test("unwrap shakes, unties, then opens, in order", () => {
		const { open, shakeEnd, untie } = TIMING.unwrap;
		const shaking = giftPose("unwrap", shakeEnd / 3, false);
		expect(Math.abs(shaking.tilt)).toBeGreaterThan(0);
		expect(shaking.bowOff).toBe(0);
		expect(giftPose("unwrap", untie, false).bowOff).toBe(0);
		expect(giftPose("unwrap", open, false).lidOpen).toBe(0);
		const done = giftPose("unwrap", LATE, false);
		expect(done.bowOff).toBe(1);
		expect(done.ribbonOff).toBe(1);
		expect(done.lidOpen).toBe(1);
		expect(done.tilt).toBeCloseTo(0);
	});

	test("calm: nothing shakes and every step is done", () => {
		for (const t of [0, 0.3, 1.5]) {
			expect(giftPose("waiting", t, true).tilt).toBe(0);
			expect(giftPose("shake", t, true).tilt).toBe(0);
			expect(giftPose("unwrap", t, true).lidOpen).toBe(1);
		}
		const untied = giftPose("untie", 0, true);
		expect(untied.bowOff).toBe(1);
		expect(untied.lidOpen).toBe(0);
	});
});

describe("the reward", () => {
	test("only open and unwrap show it", () => {
		expect(riseDelay("idle")).toBeNull();
		expect(riseDelay("waiting")).toBeNull();
		expect(riseDelay("untie")).toBeNull();
		expect(riseDelay("unwrap")).toBe(TIMING.unwrap.rise);
		expect(riseDelay("open")).toBeGreaterThan(0);
	});

	test("its clock starts at the rise moment, or when it arrives late", () => {
		const delay = TIMING.unwrap.rise;
		expect(rewardClock(5, "idle", 0, 0)).toBeNull();
		expect(rewardClock(1 + delay - 0.1, "unwrap", 1, 0)).toBeNull();
		expect(rewardClock(1 + delay + 0.5, "unwrap", 1, 0)).toBeCloseTo(0.5);
		expect(rewardClock(8, "unwrap", 1, 7)).toBeCloseTo(1);
		expect(rewardClock(6, "unwrap", 1, 7)).toBeNull();
	});

	test("hidden, rising, then swaying", () => {
		expect(rewardPose(null, false)).toEqual({ opacity: 0, rise: 0, spin: 0 });
		const start = rewardPose(0, false);
		expect(start.opacity).toBe(0);
		expect(start.rise).toBeCloseTo(0);
		const up = rewardPose(TIMING.rise, false);
		expect(up.opacity).toBe(1);
		expect(up.rise).toBeCloseTo(1);
	});

	test("calm: already up, fades in, does not turn", () => {
		const start = rewardPose(0, true);
		expect(start.rise).toBe(1);
		expect(start.opacity).toBe(0);
		expect(rewardPose(TIMING.fade, true)).toEqual({
			opacity: 1,
			rise: 1,
			spin: 0,
		});
	});
});

describe("samePose", () => {
	test("tiny differences count as the same picture", () => {
		const a = giftPose("open", LATE, false);
		expect(samePose(a, { ...a })).toBe(true);
		expect(samePose(a, { ...a, glow: a.glow - 1e-6 })).toBe(true);
		expect(samePose(a, { ...a, lidOpen: 0.5 })).toBe(false);
	});
});

/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import {
	IDLE_TILT,
	idlePose,
	restPose,
	tossFrom,
	tossFromRest,
	tossPose,
} from "./coin-flight";
import type { Side } from "./types";

const TAU = Math.PI * 2;
const SIDES: Side[] = [1, 2];
/** Starts of a toss: RED in front, BLU in front, and nearly edge on. */
const STARTS = [0, 0.4, 1.5, 1.7, Math.PI, 4, 6];

/** `a` and `b` are the same angle. */
function sameAngle(a: number, b: number) {
	expect(Math.cos(a - b)).toBeCloseTo(1, 6);
}

describe("coinflip coin moves", () => {
	test("the waiting coin makes full turns and never rests", () => {
		sameAngle(idlePose(1000).yaw, idlePose(1000 + 4500).yaw);
		for (let i = 0; i < 200; i += 1) {
			expect(idlePose(i * 16).yaw).not.toBe(idlePose((i + 1) * 16).yaw);
		}
	});

	test("a toss starts in the pose the waiting coin was in", () => {
		// RED in front: the same pose. BLU in front: a half flip, mirrored.
		const red = tossFrom(0.4);
		expect(red.flip).toBe(IDLE_TILT);
		expect(red.yaw).toBeCloseTo(0.4, 6);
		const blu = tossFrom(Math.PI - 0.4);
		expect(blu.flip).toBeCloseTo(Math.PI + IDLE_TILT, 6);
		expect(blu.yaw).toBeCloseTo(0.4, 6);
		for (const yaw of STARTS) {
			const from = tossFrom(yaw);
			expect(Math.abs(from.yaw)).toBeLessThanOrEqual(Math.PI / 2);
			expect(tossPose(0, from, 1)).toEqual({ ...from, sweep: -1 });
		}
	});

	test.each(SIDES)("a toss ends at rest on side %d", (side) => {
		const rest = restPose(side);
		for (const yaw of STARTS) {
			const from = tossFrom(yaw);
			const end = tossPose(1, from, side);
			sameAngle(end.flip, rest.flip);
			expect(end.yaw).toBeCloseTo(rest.yaw, 6);
			// Already flat as it touches down, before the rock.
			sameAngle(tossPose(0.8, from, side).flip, rest.flip);
			// At least four turns in the air, wherever it started.
			expect(end.flip - from.flip).toBeGreaterThan(4 * TAU);
		}
	});

	test.each(SIDES)("a replay goes from rest to rest on side %d", (side) => {
		const rest = restPose(side);
		const from = tossFromRest(side);
		expect(tossPose(0, from, side)).toEqual({
			flip: rest.flip,
			sweep: -1,
			yaw: rest.yaw,
		});
		const end = tossPose(1, from, side);
		sameAngle(end.flip, rest.flip);
		expect(end.yaw).toBeCloseTo(rest.yaw, 6);
		expect(end.flip - from.flip).toBeGreaterThan(4 * TAU);
	});

	test("the coin only flips forwards in the air", () => {
		const from = tossFrom(2.6);
		let last = from.flip;
		for (let t = 0.01; t <= 0.8; t += 0.01) {
			const { flip } = tossPose(t, from, 2);
			expect(flip).toBeGreaterThanOrEqual(last);
			last = flip;
		}
	});

	test("RED and BLU rest face on, leaning the same way", () => {
		const red = restPose(1);
		const blu = restPose(2);
		expect(Math.cos(red.flip)).toBeGreaterThan(0.9);
		expect(Math.cos(blu.flip)).toBeLessThan(-0.9);
		expect(blu.flip - red.flip).toBeCloseTo(Math.PI, 6);
		expect(blu.yaw).toBeCloseTo(-red.yaw, 6);
	});

	test("a light crosses the coin as it comes to rest, then now and then", () => {
		expect(restPose(1, 0).sweep).toBe(0);
		expect(restPose(1, 550).sweep).toBeCloseTo(0.5, 6);
		expect(restPose(1, 2500).sweep).toBe(-1);
		expect(restPose(1, 5550).sweep).toBeCloseTo(0.5, 6);
	});
});

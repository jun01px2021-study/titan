import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { type Course, makeCourse, ZONES } from "@hype/contracts/climb-engine";

import { CLEARANCE_DIR } from "../../../../scripts/climb/check-clearance";
import { type Box, boxBlocked, parseClearance } from "./clearance";
import { crateBox, feetOn, HOP_SAMPLES, hopSweep, hullBox } from "./layout";
import {
	boxToMap,
	FLOORS_AHEAD,
	placementFrame,
	placeNow,
	wrongSide,
	zoneBoxes,
} from "./placement";

const SEEDS = [1, 514, 20_261_224];
/** Touching faces are not inside each other. */
const TOUCH = 1e-6;
/** The farthest a fall drops off the tower (climber.ts), in metres. */
const FALL = 6;

function inside(a: Box, b: Box): boolean {
	return ([0, 1, 2] as const).every(
		(axis) =>
			a.min[axis] < b.max[axis] - TOUCH && b.min[axis] < a.max[axis] - TOUCH
	);
}

/** The crates near enough to a floor for its climber to reach. */
function cratesNear(course: Course, floor: number): Box[] {
	const crates: Box[] = [];
	for (let at = Math.max(0, floor - 9); at <= floor + 5; at += 1) {
		crates.push(crateBox(course.at(at).x, at));
	}
	return crates;
}

/** The floors where a climber passes through a crate, of the boxes `way`
 * says he sweeps from each floor. */
function clipped(way: (course: Course, floor: number) => Box[]): string[] {
	const hits: string[] = [];
	for (const seed of SEEDS) {
		const course = makeCourse(seed);
		for (let floor = 0; floor < 220; floor += 1) {
			const crates = cratesNear(course, floor);
			if (
				way(course, floor).some((box) => crates.some((c) => inside(box, c)))
			) {
				hits.push(`seed ${seed}, floor ${floor}`);
			}
		}
	}
	return hits;
}

describe("the climber and the tower's crates (#514)", () => {
	test("a hop to the next crate never passes through one", () => {
		expect(
			clipped((course, floor) =>
				hopSweep(
					feetOn(course.at(floor).x, floor),
					feetOn(course.at(floor + 1).x, floor + 1)
				)
			)
		).toEqual([]);
	});

	test("nor does a wrong step, nor the fall after it", () => {
		expect(
			clipped((course, floor) => {
				const over = feetOn(wrongSide(course, floor), floor + 1);
				const hull = hullBox(over);
				const fall: Box = {
					max: hull.max,
					min: [hull.min[0], hull.min[1] - FALL, hull.min[2]],
				};
				return [...hopSweep(feetOn(course.at(floor).x, floor), over), fall];
			})
		).toEqual([]);
	});
});

describe("the tower in the real maps (#514)", () => {
	for (const [zone, info] of ZONES.entries()) {
		test(`${info.name}: no hop, crate or climber is inside the map`, () => {
			const grid = parseClearance(
				new Uint8Array(
					gunzipSync(readFileSync(join(CLEARANCE_DIR, `${info.map}.bin`)))
				)
			);
			const last = (ZONES[zone + 1]?.from ?? info.from) + FLOORS_AHEAD;
			for (const seed of SEEDS) {
				const course = makeCourse(seed);
				const frame = placementFrame(
					placeNow(grid, course, zone),
					course,
					info
				);
				const blocked = zoneBoxes(course, zone, last, HOP_SAMPLES).flatMap(
					({ boxes }, at) =>
						boxes.some((box) => boxBlocked(grid, boxToMap(frame, box)))
							? [`seed ${seed}, floor ${info.from + at}`]
							: []
				);
				expect(blocked).toEqual([]);
			}
		}, 30_000);
	}
});

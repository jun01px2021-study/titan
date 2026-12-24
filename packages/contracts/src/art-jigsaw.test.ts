import { describe, expect, test } from "bun:test";

import {
	JIGSAW_HEIGHT,
	JIGSAW_PIECES,
	JIGSAW_WIDTH,
	jigsawPiece,
} from "./art-jigsaw";

const NUMBER_RE = /-?\d+\.\d/g;

/** The points of an outline, as "x y". */
function points(path: string): string[] {
	const numbers = path.match(NUMBER_RE) ?? [];
	return numbers.flatMap((x, i) =>
		i % 2 === 0 ? [`${x} ${numbers[i + 1]}`] : []
	);
}

describe("the jigsaw", () => {
	test("is nine closed pieces", () => {
		expect(JIGSAW_PIECES).toHaveLength(9);
		for (const { path } of JIGSAW_PIECES) {
			expect(path.startsWith("M")).toBe(true);
			expect(path.endsWith("Z")).toBe(true);
		}
	});

	test("two neighbours share every point of the cut between them", () => {
		// A cut has its two corners and the 13 points of the tab.
		const shared = (a: number, b: number) => {
			const other = new Set(points(jigsawPiece(b).path));
			return new Set(
				points(jigsawPiece(a).path).filter((point) => other.has(point))
			).size;
		};
		for (const index of [0, 1, 3, 4, 6, 7]) {
			expect(shared(index, index + 1)).toBe(15);
		}
		for (const index of [0, 1, 2, 3, 4, 5]) {
			expect(shared(index, index + 3)).toBe(15);
		}
		expect(shared(0, 8)).toBe(0);
	});

	test("every piece fits in its own box and in the picture", () => {
		for (const { box, path } of JIGSAW_PIECES) {
			for (const point of points(path)) {
				const [x = 0, y = 0] = point.split(" ").map(Number);
				expect(x).toBeGreaterThanOrEqual(Math.max(0, box.x));
				expect(x).toBeLessThanOrEqual(
					Math.min(JIGSAW_WIDTH, box.x + box.width)
				);
				expect(y).toBeGreaterThanOrEqual(Math.max(0, box.y));
				expect(y).toBeLessThanOrEqual(
					Math.min(JIGSAW_HEIGHT, box.y + box.height)
				);
			}
		}
	});
});

import { describe, expect, test } from "bun:test";

import { advance, newFlight } from "./sleigh-loop";
import { onCanvas, type SleighCanvas } from "./sleigh-painter";

/** A canvas that only remembers whether there is something on it. */
function board() {
	const canvas = { blank: true, painted: 0 };
	const painter = onCanvas({
		dispose: () => undefined,
		frame: () => {
			canvas.blank = true;
		},
		paint: () => {
			canvas.blank = false;
			canvas.painted += 1;
		},
	});
	return { canvas, painter };
}

describe("a run that stands still", () => {
	const flight = newFlight(2046);
	/** What the loop does with a paused run, once a frame. */
	const rest = (painter: SleighCanvas) => {
		if (!painter.shows(flight.game)) {
			painter.paint(advance(flight, 0));
		}
	};

	test("is painted once, not every frame", () => {
		const { canvas, painter } = board();
		painter.frame(800, 600);
		for (let i = 0; i < 5; i += 1) {
			rest(painter);
		}
		expect(canvas).toEqual({ blank: false, painted: 1 });
	});

	test("is painted again after the canvas got a size, also its own", () => {
		const { canvas, painter } = board();
		for (const [width, height] of [
			[390, 844],
			[844, 390],
			[844, 390],
		] as const) {
			painter.frame(width, height);
			expect(canvas.blank).toBe(true);
			rest(painter);
			expect(canvas.blank).toBe(false);
		}
		expect(canvas.painted).toBe(3);
	});

	test("the picture of another run does not count", () => {
		const { painter } = board();
		painter.paint(advance(newFlight(1), 0));
		expect(painter.shows(flight.game)).toBe(false);
	});
});

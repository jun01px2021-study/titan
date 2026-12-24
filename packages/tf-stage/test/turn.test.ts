import { describe, expect, test } from "bun:test";

import { createTurner } from "../src/turn";

const FRAME = 1 / 60;

/** A canvas that only hears pointers, and a way to press, move and let go. */
function handle(reducedMotion: boolean, onClick?: () => void) {
	const canvas = Object.assign(new EventTarget(), {
		setPointerCapture: () => undefined,
	});
	const turner = createTurner(
		canvas as unknown as HTMLCanvasElement,
		0,
		true,
		reducedMotion,
		onClick
	);
	const point = (type: string, clientX: number) =>
		canvas.dispatchEvent(
			Object.assign(new Event(type), { clientX, pointerId: 1 })
		);
	return { point, turner };
}

describe("turning a merc by hand", () => {
	test("a merc let go while turning coasts on", () => {
		const { point, turner } = handle(false);
		point("pointerdown", 100);
		point("pointermove", 120);
		const held = turner.step(FRAME);
		expect(held).toBeGreaterThan(0);
		point("pointerup", 120);
		expect(turner.step(FRAME)).toBeGreaterThan(held);
	});

	test("one held still first stays about where he was put", () => {
		const { point, turner } = handle(false);
		point("pointerdown", 100);
		point("pointermove", 120);
		let held = 0;
		for (let i = 0; i < 30; i += 1) {
			held = turner.step(FRAME);
		}
		point("pointerup", 120);
		let after = held;
		for (let i = 0; i < 60; i += 1) {
			after = turner.step(FRAME);
		}
		expect(after).toBeCloseTo(held, 3);
	});

	test("under reduced motion he stops where he is let go", () => {
		for (const end of ["pointerup", "pointercancel"]) {
			const { point, turner } = handle(true);
			point("pointerdown", 100);
			point("pointermove", 120);
			const held = turner.step(FRAME);
			point(end, 120);
			expect(turner.step(FRAME)).toBe(held);
		}
	});

	test("a press that did not move is a click", () => {
		let clicks = 0;
		const { point } = handle(false, () => {
			clicks += 1;
		});
		point("pointerdown", 100);
		point("pointerup", 101);
		expect(clicks).toBe(1);
		point("pointerdown", 100);
		point("pointermove", 130);
		point("pointerup", 130);
		expect(clicks).toBe(1);
	});
});

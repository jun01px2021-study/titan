import { describe, expect, test } from "bun:test";
import type { ViewerOptions } from "./engine";
import { createTurn, FIRST_SPIN_AFTER, REST_YAW } from "./engine-turn";

/** A canvas that takes listeners and pointer capture, enough for the turn. */
function fakeCanvas() {
	const listeners = new Map<string, (e: unknown) => void>();
	const canvas = {
		addEventListener: (type: string, fn: (e: unknown) => void) => {
			listeners.set(type, fn);
		},
		hasPointerCapture: () => true,
		releasePointerCapture: () => undefined,
		removeEventListener: (type: string) => {
			listeners.delete(type);
		},
		setPointerCapture: () => undefined,
	};
	return { canvas: canvas as unknown as HTMLCanvasElement, listeners };
}

function turnOf(turn: ViewerOptions["turn"]) {
	const { canvas, listeners } = fakeCanvas();
	const options = { animate: true, turn } as ViewerOptions;
	return { listeners, turn: createTurn(canvas, options) };
}

/** Steps the turn `seconds` at 60 frames a second; the last angle. */
function run(
	turn: ReturnType<typeof createTurn>,
	from: number,
	seconds: number
) {
	let yaw: number | null = null;
	const frames = Math.round(seconds * 60);
	for (let i = 1; i <= frames; i += 1) {
		yaw = turn.step(1 / 60, from + i / 60) ?? yaw;
	}
	return yaw ?? Number.NaN;
}

/** Whether the figure's face points toward the camera (within 90 degrees). */
const facesViewer = (yaw: number) => Math.cos(yaw) > 0;

describe("worn look turn", () => {
	test("a spinning figure first faces the viewer", () => {
		const { turn } = turnOf("spin");
		const first = turn.step(1 / 60, 0);
		expect(first).toBe(REST_YAW);
		for (let t = 0.5; t < FIRST_SPIN_AFTER; t += 0.5) {
			const yaw = run(turn, t - 0.5, 0.5);
			expect(yaw).toBeCloseTo(REST_YAW, 5);
			expect(facesViewer(yaw)).toBe(true);
		}
	});

	test("then it spins all the way round", () => {
		const { turn } = turnOf("spin");
		const yaw = run(turn, 0, FIRST_SPIN_AFTER + 10);
		expect(yaw - REST_YAW).toBeGreaterThan(Math.PI);
	});

	test("a swaying figure always faces the viewer", () => {
		const { turn } = turnOf("sway");
		for (let t = 0; t < 60; t += 0.25) {
			const yaw = run(turn, t, 0.25);
			expect(facesViewer(yaw)).toBe(true);
		}
	});

	test("a swaying figure eases back after a drag", () => {
		const { listeners, turn } = turnOf("sway");
		const pointer = (type: string, clientX: number) =>
			listeners.get(type)?.({ clientX, pointerId: 1 });
		pointer("pointerdown", 0);
		pointer("pointermove", 280);
		// Held still before lifting: no carry after the finger lifts.
		pointer("pointermove", 280);
		pointer("pointerup", 280);
		const dragged = turn.step(1 / 60, 0) ?? Number.NaN;
		expect(facesViewer(dragged)).toBe(false);
		expect(facesViewer(run(turn, 0, 20))).toBe(true);
	});

	test("it is busy while it is turned by hand or a picture is asked for", () => {
		const { listeners, turn } = turnOf("sway");
		const pointer = (type: string, clientX: number) =>
			listeners.get(type)?.({ clientX, pointerId: 1 });
		turn.step(1 / 60, 0);
		expect(turn.busy()).toBe(false);
		pointer("pointerdown", 0);
		pointer("pointermove", 40);
		expect(turn.busy()).toBe(true);
		pointer("pointerup", 40);
		// The figure carries on a little after the finger lifts.
		turn.step(1 / 60, 0);
		expect(turn.busy()).toBe(true);
		run(turn, 0, 5);
		expect(turn.busy()).toBe(false);
		turn.redraw();
		expect(turn.busy()).toBe(true);
		turn.step(1 / 60, 5);
		expect(turn.busy()).toBe(false);
	});

	test("a figure that does not turn holds its rest angle", () => {
		const { turn } = turnOf("none");
		expect(run(turn, 0, 30)).toBe(REST_YAW);
	});

	test("a reset faces it as at first, after a drag and a spin", () => {
		const { listeners, turn } = turnOf("spin");
		run(turn, 0, FIRST_SPIN_AFTER + 2);
		const finger = { pointerId: 1 };
		listeners.get("pointerdown")?.({ ...finger, clientX: 0 });
		listeners.get("pointermove")?.({ ...finger, clientX: 90 });
		listeners.get("pointerup")?.(finger);
		expect(turn.step(1 / 60, 7)).not.toBeCloseTo(REST_YAW);
		turn.reset();
		expect(turn.busy()).toBe(true);
		expect(turn.step(1 / 60, 7.1)).toBe(REST_YAW);
	});
});

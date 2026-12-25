/// <reference types="bun" />
import { expect, test } from "bun:test";

import { createFigureView } from "./engine-view";

test("zooms from the view the figure was framed with, and draws it again", () => {
	const seen: string[] = [];
	const camera = {
		updateProjectionMatrix: () => {
			seen.push("camera");
		},
		zoom: 0.8,
	};
	const view = createFigureView(camera, {
		redraw: () => {
			seen.push("drawn");
		},
		reset: () => {
			seen.push("reset");
		},
	});
	view.setZoom(2);
	expect(camera.zoom).toBeCloseTo(1.6);
	view.setZoom(1);
	expect(camera.zoom).toBeCloseTo(0.8);
	expect(seen).toEqual(["camera", "drawn", "camera", "drawn"]);
	view.reset();
	expect(seen.at(-1)).toBe("reset");
});

/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { createStageControl, MAX_ZOOM, MIN_ZOOM } from "./stage-control";

function fakeStage() {
	const zooms: number[] = [];
	let resets = 0;
	return {
		reset: () => {
			resets += 1;
		},
		resets: () => resets,
		setZoom: (zoom: number) => {
			zooms.push(zoom);
		},
		zooms,
	};
}

describe("the viewer's control of its figure", () => {
	test("zooms the figure within its limits", () => {
		const control = createStageControl();
		const stage = fakeStage();
		control.attach(stage);
		control.zoomBy(2);
		control.zoomBy(100);
		control.zoomBy(100);
		control.zoomBy(0.0001);
		expect(stage.zooms).toEqual([2, MAX_ZOOM, MIN_ZOOM]);
		expect(control.zoom()).toBe(MIN_ZOOM);
	});

	test("a reset gives back the whole figure and its first angle", () => {
		const control = createStageControl();
		const stage = fakeStage();
		control.attach(stage);
		control.zoomBy(3);
		control.reset();
		expect(stage.zooms).toEqual([3, 1]);
		expect(stage.resets()).toBe(1);
	});

	test("the next figure keeps the zoom, one taken away hears nothing", () => {
		const control = createStageControl();
		const first = fakeStage();
		const detach = control.attach(first);
		control.zoomBy(2);
		detach();
		const second = fakeStage();
		control.attach(second);
		control.zoomBy(2);
		expect(first.zooms).toEqual([2]);
		expect(second.zooms).toEqual([2, 4]);
	});

	test("a figure that swaps for another one stays on show", () => {
		const control = createStageControl();
		let heard = 0;
		const stop = control.subscribe(() => {
			heard += 1;
		});
		control.report("loading");
		control.report("ready");
		control.report("loading");
		expect(control.state()).toBe("ready");
		expect(heard).toBe(1);
		control.report("failed");
		expect(control.state()).toBe("failed");
		stop();
		control.zoomBy(2);
		expect(heard).toBe(2);
	});
});

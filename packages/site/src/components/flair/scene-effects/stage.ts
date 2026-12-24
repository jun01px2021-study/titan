// Runs the moving effects (#1835) on a canvas: its size, day and night, and
// the clock. A page that asks for calm gets one still picture.
import type { ThemeEffect } from "@hype/contracts/theme-scenery";

import { type Field, type Show, showOf } from "./show";

export interface EffectStage {
	pause: () => void;
	/** Moves; `still` draws one picture and stops. */
	play: (still: boolean) => void;
}

/** Sharp enough for soft pictures; a phone has smaller pixels. */
const SHARPEST = { mouse: 1.25, touch: 1.75 } as const;
const WIDEST = 1920;
/** A tile of the designer shows a scene this wide. */
const TILE_SCENE = 560;
/** Day and night change with a click: looked up this often, in seconds. */
const LOOK_EVERY = 0.4;

export function createStage(
	canvas: HTMLCanvasElement,
	effects: readonly ThemeEffect[],
	{ tile, time }: { tile: boolean; time?: "day" | "night" }
): EffectStage | null {
	const pen = canvas.getContext("2d");
	// The preview of the designer is a frame with a window of its own.
	const view = canvas.ownerDocument.defaultView;
	if (!(pen && view)) {
		return null;
	}
	const touch = view.matchMedia("(pointer: coarse)").matches;
	let shows: Show[] = [];
	let sharp = 1;
	let night: boolean | undefined;
	let frame = 0;
	let last = 0;
	let looked = 0;
	let calm = false;

	const isNight = () =>
		time ? time === "night" : canvas.closest(".dark") !== null;

	const draw = () => {
		pen.setTransform(1, 0, 0, 1, 0, 0);
		pen.clearRect(0, 0, canvas.width, canvas.height);
		pen.setTransform(sharp, 0, 0, sharp, 0, 0);
		for (const show of shows) {
			pen.globalAlpha = 1;
			show.draw(pen);
		}
	};

	/** Puts the effects on a canvas of the size it has now. */
	const fit = () => {
		const { clientHeight, clientWidth } = canvas;
		if (clientWidth === 0 || clientHeight === 0) {
			return;
		}
		const ratio = Math.min(
			view.devicePixelRatio || 1,
			touch ? SHARPEST.touch : SHARPEST.mouse,
			WIDEST / clientWidth
		);
		canvas.width = Math.round(clientWidth * ratio);
		canvas.height = Math.round(clientHeight * ratio);
		sharp = tile ? canvas.width / TILE_SCENE : ratio;
		night = isNight();
		const field: Field = {
			height: canvas.height / sharp,
			night,
			sharp,
			width: canvas.width / sharp,
		};
		shows = effects.flatMap((effect) => showOf(effect, field) ?? []);
		draw();
	};

	const look = () => {
		if (night !== undefined && night !== isNight()) {
			fit();
		}
	};

	const tick = (at: number) => {
		const seconds = Math.min(0.05, Math.max(0, (at - last) / 1000));
		last = at;
		looked += seconds;
		if (looked > LOOK_EVERY) {
			looked = 0;
			look();
		}
		for (const show of shows) {
			show.move(seconds);
		}
		draw();
		frame = view.requestAnimationFrame(tick);
	};

	const resize = new ResizeObserver(() => {
		const width = canvas.clientWidth;
		// A phone's bar that slides away is no new size.
		if (shows.length === 0 || Math.abs(width * sharpOf() - canvas.width) > 2) {
			fit();
		}
	});
	const sharpOf = () =>
		tile ? (sharp * TILE_SCENE) / canvas.clientWidth : sharp;
	const themes = new MutationObserver(() => calm && look());

	return {
		pause: () => {
			view.cancelAnimationFrame(frame);
			frame = 0;
			resize.disconnect();
			themes.disconnect();
		},
		play: (still) => {
			calm = still;
			if (shows.length === 0) {
				fit();
			}
			resize.observe(canvas);
			themes.observe(canvas.ownerDocument.documentElement, {
				attributeFilter: ["class"],
			});
			if (!(still || frame)) {
				last = view.performance.now();
				frame = view.requestAnimationFrame(tick);
			}
		},
	};
}

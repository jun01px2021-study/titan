// The drawing side of UnusualBackdrop (unusual-backdrop.tsx), loaded when one
// is on screen: one effect of the game's own particle data
// (worn-look/fx-player), framed to fit the box (worn-look/fx-frame).
import { Object3D, Scene } from "three";

import { LOST_FX_BASE } from "@/components/commerce/plus-lost";
import { dropEffect } from "@/components/worn-look/drop-effect";
import {
	createRenderer,
	effectOptions,
	frameEffect,
	keepPlaying,
} from "@/components/worn-look/fx-frame";
import { type Effect, loadEffect } from "@/components/worn-look/fx-player";
import { prefersReducedMotion } from "@/lib/a11y";

/** Draws a loaded effect into `box` until the returned function is called. */
function show(box: HTMLElement, scene: Scene, effect: Effect, moving: boolean) {
	const view = frameEffect(effect);
	const renderer = view ? createRenderer() : null;
	if (!(view && renderer)) {
		dropEffect(effect);
		return () => undefined;
	}
	const canvas = renderer.domElement;
	canvas.className = "absolute inset-0 size-full";
	box.append(canvas);

	const draw = () => renderer.render(scene, view.camera);
	const fit = () => {
		const width = box.clientWidth;
		const height = box.clientHeight;
		if (width === 0 || height === 0) {
			return;
		}
		view.fit(width / height);
		renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
		renderer.setSize(width, height, false);
		draw();
	};
	fit();
	const resized = new ResizeObserver(fit);
	resized.observe(box);
	const stop = moving ? keepPlaying(effect, draw, view.time) : () => undefined;
	return () => {
		stop();
		resized.disconnect();
		dropEffect(effect);
		canvas.remove();
		renderer.dispose();
		renderer.forceContextLoss();
	};
}

/**
 * Plays effect `id` in `box`; the returned function ends it and frees all it
 * took. Without `moving`, or when nothing may move, it is one still frame.
 */
export function playBackdrop(
	box: HTMLElement,
	id: number,
	moving: boolean
): () => void {
	const scene = new Scene();
	const anchor = new Object3D();
	scene.add(anchor);
	let gone = false;
	let stop: (() => void) | null = null;
	loadEffect(LOST_FX_BASE, id, scene, anchor, effectOptions(id))
		.then((effect) => {
			if (gone) {
				dropEffect(effect);
			} else {
				stop = show(box, scene, effect, moving && !prefersReducedMotion());
			}
		})
		// No file for this effect (yet): nothing is drawn.
		.catch(() => undefined);
	return () => {
		gone = true;
		stop?.();
	};
}

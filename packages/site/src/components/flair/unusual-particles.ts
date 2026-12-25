// TF2's own Unusual effects playing on an avatar (#1897): the game's particles,
// framed as in the still that shows until the first picture is drawn. Loaded
// (three.js with it) only for an avatar on screen that may move: a large one
// plays it live, a list films it once (unusual-recorder.ts).
// apps/web/scripts/unusual-art draws the stills with it.
import {
	type Mesh,
	Object3D,
	Scene,
	type ShaderMaterial,
	type WebGLRenderer,
} from "three";

import { dropEffect } from "@/components/worn-look/drop-effect";
import {
	createRenderer,
	effectOptions,
	frameEffect,
	keepPlaying,
} from "@/components/worn-look/fx-frame";
import { type Effect, loadEffect } from "@/components/worn-look/fx-player";
import { platform } from "@/lib/platform";
import { unusualCanvas } from "./unusual-canvas";

/** The folder of the exported effects (its fx/<id>.json). */
const FX_BASE = "/assets/tf2/fx-all/";

/** A glow only adds light, which is nothing on a white page or in a picture
 * file: its cover rises to its brightest colour. So near to a face the glows
 * are half as strong, or a cloud of them is one white lump. */
const COVER = `if (additive > 0.5) gl_FragColor *= 0.5;
gl_FragColor.a = max(gl_FragColor.a, max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)));`;

/** The edges of the picture fade (flair-avatar.css): the effect stays off them. */
const ROOM = 1.2;

/** The box of the effect in flair-avatar.css, width to height. */
const ASPECT = 1.75;
/**
 * The large sprites of an effect are at least this part of the box's height:
 * the flies and sparks of some would be less than a pixel on an avatar.
 */
const LEAST = 0.1;
/** They grow no more than this many times. */
const MOST_GROWTH = 3.5;
const SPRITE_SIZE = /\* iMisc\.x/g;

/** The materials of the effect for an avatar, its sprites `grown` times as large. */
function dress(effect: Effect, grown: number) {
	effect.group.traverse((node) => {
		if (!(node as Mesh).isMesh) {
			return;
		}
		const material = (node as Mesh).material as ShaderMaterial;
		const end = material.fragmentShader.lastIndexOf("}");
		material.fragmentShader = `${material.fragmentShader.slice(0, end)}${COVER}\n}`;
		material.vertexShader = material.vertexShader.replace(
			SPRITE_SIZE,
			`* iMisc.x * ${grown.toFixed(2)}`
		);
		material.needsUpdate = true;
	});
}

// One WebGL canvas for every avatar of the page (a browser allows few): each
// picture is drawn on it and copied to the avatar's own canvas.
let shared: WebGLRenderer | null = null;
let users = 0;
/** It stays this long after its last effect: the next one is often near. */
const REST_MS = 5000;
let rest: number | undefined;

function takeRenderer(): WebGLRenderer | null {
	shared ??= createRenderer();
	if (shared) {
		users += 1;
	}
	return shared;
}

function leaveRenderer() {
	users -= 1;
	window.clearTimeout(rest);
	rest = window.setTimeout(() => {
		if (users === 0) {
			shared?.dispose();
			shared?.forceContextLoss();
			shared = null;
		}
	}, REST_MS);
}

/** Draws the effect on `canvas`, as large as the canvas is; null when it can't. */
function painter(
	canvas: HTMLCanvasElement,
	scene: Scene,
	effect: Effect
): { draw: () => void; time: number } | null {
	const view = frameEffect(effect);
	const ink = view ? canvas.getContext("2d") : null;
	const renderer = ink ? takeRenderer() : null;
	if (!(view && ink && renderer)) {
		return null;
	}
	const grown = LEAST / Math.max(view.fit(ASPECT, ROOM), 0.001);
	dress(effect, Math.min(Math.max(grown, 1), MOST_GROWTH));
	const draw = () => {
		const { height, width } = canvas;
		if (width === 0 || height === 0) {
			return;
		}
		const from = renderer.domElement;
		if (from.width !== width || from.height !== height) {
			renderer.setSize(width, height, false);
		}
		view.fit(width / height, ROOM);
		renderer.render(scene, view.camera);
		ink.clearRect(0, 0, width, height);
		ink.drawImage(from, 0, 0);
	};
	return { draw, time: view.time };
}

/** Effect `id`, ready to be drawn on `canvas`; null when it can't be. */
export async function openParticles(canvas: HTMLCanvasElement, id: number) {
	const scene = new Scene();
	const anchor = new Object3D();
	scene.add(anchor);
	const effect = await loadEffect(
		platform().art(FX_BASE),
		id,
		scene,
		anchor,
		effectOptions(id)
	);
	const picture = painter(canvas, scene, effect);
	if (!picture) {
		dropEffect(effect);
		return null;
	}
	return {
		close: () => {
			dropEffect(effect);
			leaveRenderer();
		},
		draw: picture.draw,
		effect,
		time: picture.time,
	};
}

/**
 * Plays effect `id` in `box` until the returned function is called. Without a
 * file for the effect or without WebGL nothing happens, and the still stays.
 */
export function playParticles(box: HTMLElement, id: number): () => void {
	const { canvas, drop, show } = unusualCanvas(box);
	let gone = false;
	let stop: (() => void) | null = null;
	openParticles(canvas, id)
		.then((open) => {
			if (!open) {
				return;
			}
			if (gone) {
				open.close();
				return;
			}
			open.draw();
			show();
			const end = keepPlaying(open.effect, open.draw, open.time);
			stop = () => {
				end();
				open.close();
			};
		})
		.catch(() => undefined);
	return () => {
		gone = true;
		stop?.();
		drop();
	};
}

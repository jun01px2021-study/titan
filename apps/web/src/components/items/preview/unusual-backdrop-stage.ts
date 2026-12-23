// The drawing side of UnusualBackdrop (unusual-backdrop.tsx), loaded when one
// is on screen: one effect of the game's own particle data
// (worn-look/fx-player), seen from the front and a little from above, on a
// clear canvas. How big an effect is differs a lot, so it plays a few seconds
// unseen first and the picture is framed round what it drew.
import {
	type InstancedBufferGeometry,
	type Material,
	Object3D,
	OrthographicCamera,
	Scene,
	SRGBColorSpace,
	Vector3,
	WebGLRenderer,
} from "three";

import { LOST_FX_BASE } from "@/components/commerce/plus-lost";
import { isMesh } from "@/components/worn-look/engine-materials";
import { type Effect, loadEffect } from "@/components/worn-look/fx-player";
import { prefersReducedMotion } from "@/lib/a11y";

/** Seconds an effect has already played when it is first measured. */
const WARM = 3;
/** It is measured this often, this many seconds apart. */
const LOOKS = 8;
const LOOK_EVERY = 0.4;
/** The part of the sprites left out on each side: a few always stray. */
const STRAY = 0.04;
/** How much of a sprite's half size counts: its edges are clear. */
const SOLID = 0.7;
/** A sprite fainter than this isn't measured. */
const FAINT = 0.05;
/** A small backdrop needs no more than 30 pictures a second. */
const FRAME_MS = 1000 / 30;
/** How far above the front the camera stands, radians. */
const TILT = 0.2;
const DISTANCE = 50;

interface Span {
	max: number;
	min: number;
}

/** The span that holds nearly all of the given ends. */
function spanOf(lows: number[], highs: number[]): Span {
	lows.sort((a, b) => a - b);
	highs.sort((a, b) => a - b);
	const out = Math.floor(lows.length * STRAY);
	return { max: highs.at(-1 - out) ?? 1, min: lows[out] ?? -1 };
}

/** Where the effect draws, in the camera's plane; null when it draws nothing. */
function measure(effect: Effect, camera: OrthographicCamera) {
	const left: number[] = [];
	const right: number[] = [];
	const bottom: number[] = [];
	const top: number[] = [];
	const at = new Vector3();
	const look = (node: Object3D) => {
		if (!isMesh(node)) {
			return;
		}
		const geometry = node.geometry as InstancedBufferGeometry;
		const place = geometry.getAttribute("iPos");
		const color = geometry.getAttribute("iColor");
		const misc = geometry.getAttribute("iMisc");
		for (let i = 0; i < geometry.instanceCount; i += 1) {
			if (color.getW(i) < FAINT) {
				continue;
			}
			at.set(place.getX(i), place.getY(i), place.getZ(i)).applyMatrix4(
				camera.matrixWorldInverse
			);
			const half = Math.abs(misc.getX(i)) * SOLID;
			left.push(at.x - half);
			right.push(at.x + half);
			bottom.push(at.y - half);
			top.push(at.y + half);
		}
	};
	for (let i = 0; i < LOOKS; i += 1) {
		effect.update(WARM + i * LOOK_EVERY);
		effect.group.traverse(look);
	}
	return left.length > 0
		? { x: spanOf(left, right), y: spanOf(bottom, top) }
		: null;
}

/** Takes an effect off the scene and gives its GPU side back. */
function drop(effect: Effect): void {
	effect.group.removeFromParent();
	effect.group.traverse((node) => {
		if (isMesh(node)) {
			node.geometry.dispose();
			(node.material as Material).dispose();
		}
	});
	for (const texture of Object.values(effect.textures)) {
		texture.dispose();
	}
}

/** The clear canvas an effect is drawn on, or null without WebGL. */
function createRenderer(): WebGLRenderer | null {
	try {
		const renderer = new WebGLRenderer({
			alpha: true,
			powerPreference: "low-power",
			premultipliedAlpha: true,
		});
		renderer.setClearColor(0x00_00_00, 0);
		renderer.outputColorSpace = SRGBColorSpace;
		return renderer;
	} catch {
		return null;
	}
}

/** Draws a loaded effect into `box` until the returned function is called. */
function show(box: HTMLElement, scene: Scene, effect: Effect, moving: boolean) {
	const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, DISTANCE * 2);
	camera.position.set(0, Math.sin(TILT) * DISTANCE, Math.cos(TILT) * DISTANCE);
	camera.lookAt(0, 0, 0);
	camera.updateMatrixWorld(true);
	const size = measure(effect, camera);
	const renderer = size ? createRenderer() : null;
	if (!(size && renderer)) {
		drop(effect);
		return () => undefined;
	}
	const canvas = renderer.domElement;
	canvas.className = "absolute inset-0 size-full";
	box.append(canvas);

	const { x, y } = size;
	const fit = () => {
		const width = box.clientWidth;
		const height = box.clientHeight;
		if (width === 0 || height === 0) {
			return;
		}
		const aspect = width / height;
		const high = Math.max((y.max - y.min) / 2, (x.max - x.min) / 2 / aspect);
		const middleX = (x.min + x.max) / 2;
		const middleY = (y.min + y.max) / 2;
		camera.left = middleX - high * aspect;
		camera.right = middleX + high * aspect;
		camera.top = middleY + high;
		camera.bottom = middleY - high;
		camera.updateProjectionMatrix();
		renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
		renderer.setSize(width, height, false);
		renderer.render(scene, camera);
	};
	fit();
	const resized = new ResizeObserver(fit);
	resized.observe(box);

	let frame = 0;
	const from = WARM + (LOOKS - 1) * LOOK_EVERY;
	let started = 0;
	let drawn = 0;
	const tick = (now: number) => {
		frame = window.requestAnimationFrame(tick);
		started ||= now;
		if (now - drawn < FRAME_MS - 2) {
			return;
		}
		// A tab that was hidden goes on where it was, it doesn't catch up.
		if (drawn > 0 && now - drawn > 1000) {
			started += now - drawn;
		}
		drawn = now;
		effect.update(from + (now - started) / 1000);
		renderer.render(scene, camera);
	};
	if (moving) {
		frame = window.requestAnimationFrame(tick);
	}
	return () => {
		window.cancelAnimationFrame(frame);
		resized.disconnect();
		drop(effect);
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
	loadEffect(LOST_FX_BASE, id, scene, anchor)
		.then((effect) => {
			if (gone) {
				drop(effect);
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

// Where a figure draws (engine.ts): a WebGL context of its own, or the page's
// one shared context. A browser keeps only a handful of WebGL contexts per
// page, so a page that shows a whole squad (the Play page: you and four
// players) draws every figure through one renderer and copies each picture
// onto that figure's own plain 2D canvas. The shared renderer is made for the
// first figure and given back to the GPU when the last one goes.

import { onContextLost } from "@hype/tf-stage";
import {
	type Camera,
	type Plane,
	type Scene,
	SRGBColorSpace,
	WebGLRenderer,
} from "three";

/** Where one figure draws. */
export interface Surface {
	/** Gives the context (or the share of the shared one) back. */
	dispose: () => void;
	/** Draws the scene onto the figure's canvas. */
	draw: (scene: Scene, camera: Camera) => void;
	/** For the effect passes, which only figures with their own context run. */
	renderer: WebGLRenderer;
	/** Cuts the figure along a plane (the head view). */
	setCut: (cut: Plane) => void;
	/** Runs `frame` once per screen frame, or stops (null). */
	setLoop: (frame: ((ms: number) => void) | null) => void;
	/** Device pixels for one CSS pixel, at most; counts from the next `setSize`. */
	setSharpness: (most: number) => void;
	/** The figure's size in CSS pixels. */
	setSize: (width: number, height: number) => void;
}

type Frame = (ms: number) => void;

const pixelRatio = (most = 2) => Math.min(window.devicePixelRatio || 1, most);

let shared: { renderer: WebGLRenderer; users: number } | null = null;

function ownSurface(canvas: HTMLCanvasElement): Surface {
	const renderer = new WebGLRenderer({ alpha: true, antialias: true, canvas });
	renderer.setPixelRatio(pixelRatio());
	renderer.outputColorSpace = SRGBColorSpace;
	renderer.setClearColor(0x00_00_00, 0);
	return {
		dispose: () => {
			renderer.setAnimationLoop(null);
			renderer.dispose();
			renderer.forceContextLoss();
		},
		draw: (scene, camera) => renderer.render(scene, camera),
		renderer,
		setCut: (cut) => {
			renderer.clippingPlanes = [cut];
		},
		setLoop: (frame) => renderer.setAnimationLoop(frame),
		setSharpness: (most) => renderer.setPixelRatio(pixelRatio(most)),
		setSize: (width, height) => renderer.setSize(width, height, false),
	};
}

function leaseRenderer(): { renderer: WebGLRenderer; users: number } {
	if (!shared) {
		const renderer = new WebGLRenderer({ alpha: true, antialias: true });
		// Each figure gives its size in device pixels.
		renderer.setPixelRatio(1);
		renderer.outputColorSpace = SRGBColorSpace;
		renderer.setClearColor(0x00_00_00, 0);
		shared = { renderer, users: 0 };
	}
	shared.users += 1;
	return shared;
}

/** Draws `scene` with the shared renderer and copies it onto `canvas`. */
function copyOnto(
	renderer: WebGLRenderer,
	canvas: HTMLCanvasElement,
	picture: CanvasRenderingContext2D,
	scene: Scene,
	camera: Camera,
	cut: Plane | null
): void {
	const { width, height } = canvas;
	if (width === 0 || height === 0) {
		return;
	}
	const gl = renderer.domElement;
	// The shared canvas only grows, so figures of different sizes never make
	// it reallocate on every frame.
	if (gl.width < width || gl.height < height) {
		renderer.setSize(
			Math.max(gl.width, width),
			Math.max(gl.height, height),
			false
		);
	}
	renderer.setViewport(0, 0, width, height);
	renderer.setScissor(0, 0, width, height);
	renderer.setScissorTest(true);
	renderer.clippingPlanes = cut ? [cut] : [];
	renderer.setClearColor(0x00_00_00, 0);
	renderer.clear();
	renderer.render(scene, camera);
	// WebGL counts rows from the bottom: the picture is the bottom-left
	// corner. It is still in the drawing buffer within this task.
	picture.clearRect(0, 0, width, height);
	picture.drawImage(
		gl,
		0,
		gl.height - height,
		width,
		height,
		0,
		0,
		width,
		height
	);
}

function sharedSurface(canvas: HTMLCanvasElement): Surface {
	const picture = canvas.getContext("2d");
	if (!picture) {
		throw new Error("no 2D canvas for a shared figure");
	}
	const mine = leaseRenderer();
	let cut: Plane | null = null;
	let raf = 0;
	const stop = () => {
		cancelAnimationFrame(raf);
		raf = 0;
	};
	// The shared renderer has one animation loop for all its figures, so each
	// figure runs a frame loop of its own.
	const start = (frame: Frame) => {
		const loop = (ms: number) => {
			raf = requestAnimationFrame(loop);
			frame(ms);
		};
		raf = requestAnimationFrame(loop);
	};
	let released = false;
	let sharpest: number | undefined;
	// The figure's own canvas tells that the shared graphics are gone, as a
	// figure with its own context does. The next figure makes a new renderer.
	const forget = onContextLost(mine.renderer.domElement, () => {
		if (shared === mine) {
			shared = null;
		}
		canvas.dispatchEvent(new Event("webglcontextlost"));
	});
	return {
		dispose: () => {
			stop();
			forget();
			if (released) {
				return;
			}
			released = true;
			mine.users -= 1;
			if (mine.users === 0) {
				if (shared === mine) {
					shared = null;
				}
				mine.renderer.dispose();
				mine.renderer.forceContextLoss();
			}
		},
		draw: (scene, camera) =>
			copyOnto(mine.renderer, canvas, picture, scene, camera, cut),
		renderer: mine.renderer,
		setCut: (plane) => {
			cut = plane;
		},
		setLoop: (frame) => {
			stop();
			if (frame) {
				start(frame);
			}
		},
		setSharpness: (most) => {
			sharpest = most;
		},
		setSize: (width, height) => {
			const ratio = pixelRatio(sharpest);
			canvas.width = Math.round(width * ratio);
			canvas.height = Math.round(height * ratio);
		},
	};
}

/**
 * Where a figure on `canvas` draws: the page's shared context (`shared`), or
 * a context of its own. Throws when WebGL is missing.
 */
export const openSurface = (
	canvas: HTMLCanvasElement,
	useShared: boolean
): Surface => (useShared ? sharedSurface(canvas) : ownSurface(canvas));

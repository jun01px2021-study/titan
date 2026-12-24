// What every living scene shares (living-scene.tsx, #1782): its layers follow
// the pointer or the scroll, its canvas fits the screen, and it rests while
// nothing moves. What happens in it is an act: the fireworks of living-show.ts
// or the rocket of living-launch.ts.

export interface LivingShow {
	pause: () => void;
	play: () => void;
}

/** What happens in one scene. */
export interface LivingAct {
	draw: () => void;
	/** Moves rain or sand along, in every frame, also while the act rests. */
	fly?: () => void;
	/** Loads the act's own pictures, before the scene shows. */
	load?: () => Promise<unknown>;
	/** Moves everything on by this many seconds. */
	move: (dt: number) => void;
	/** The scene shows: its entrance starts. */
	open: () => void;
	/** Seconds until it draws again: 0 while something moves. */
	rest: () => number;
}

export interface LivingStage {
	readonly canvas: HTMLCanvasElement | null;
	/** Seconds since the scene opened, without the time it was paused. */
	clock: number;
	night: boolean;
	readonly pen: CanvasRenderingContext2D | null;
	/** Width of the canvas for each part of its height. */
	ratio: number;
	readonly touch: boolean;
}

/** A scene that flies on draws its act again after this long, when it rests. */
const SHORTEST_REST = 0.045;

const isNight = () => document.documentElement.classList.contains("dark");

/** Loads one picture, ready to be drawn. */
export async function pictureOf(url: string): Promise<HTMLImageElement> {
	const image = new Image();
	image.src = url;
	await image.decode();
	return image;
}

/** Waits for the pictures of the layers, so the scene never shows in parts. */
const layersOf = (root: HTMLElement) =>
	Promise.all(
		[...root.querySelectorAll(".theme-layer")].map((layer) =>
			pictureOf(getComputedStyle(layer).backgroundImage.slice(5, -2))
		)
	);

export function createStage(root: HTMLElement): LivingStage {
	const canvas = root.querySelector("canvas");
	return {
		canvas,
		clock: 0,
		night: isNight(),
		pen: canvas?.getContext("2d") ?? null,
		ratio: 1,
		touch: window.matchMedia("(pointer: coarse)").matches,
	};
}

/** Puts an act on the stage. */
export function present(
	root: HTMLElement,
	stage: LivingStage,
	act: LivingAct
): LivingShow {
	const { canvas, touch } = stage;
	const aim = { x: 0, y: 0 };
	const now = { x: 0, y: 0 };
	/** The time of the scene when its act draws again, and what it still moves. */
	let due = 0;
	let owed = 0;
	let frame = 0;
	let nap = 0;
	let last = 0;
	let opened = false;
	let playing = false;
	let ready = false;

	const fit = () => {
		if (!canvas) {
			return;
		}
		const sharp = Math.min(window.devicePixelRatio || 1, touch ? 1.5 : 1.25);
		const wide = Math.min(1600, Math.round(canvas.clientWidth * sharp));
		const tall = Math.round((wide * canvas.clientHeight) / canvas.clientWidth);
		if (wide > 0 && tall > 0 && canvas.width !== wide) {
			canvas.width = wide;
			canvas.height = tall;
		}
		stage.ratio = canvas.width / canvas.height;
	};

	const follow = (dt: number) => {
		const ease = 1 - Math.exp(-5 * dt);
		now.x += (aim.x - now.x) * ease;
		now.y += (aim.y - now.y) * ease;
		root.style.setProperty("--living-x", now.x.toFixed(4));
		root.style.setProperty("--living-y", now.y.toFixed(4));
	};

	const wake = () => {
		if (!(playing && ready) || frame) {
			return;
		}
		if (nap) {
			window.clearTimeout(nap);
			// The time slept counts, so what comes next is not late.
			stage.clock += Math.min(6, (performance.now() - last) / 1000);
			nap = 0;
		}
		last = performance.now();
		frame = requestAnimationFrame(tick);
	};

	function tick(at: number) {
		frame = 0;
		const dt = Math.min(0.05, Math.max(0, (at - last) / 1000));
		last = at;
		stage.clock += dt;
		owed += dt;
		follow(dt);
		if (act.fly) {
			act.fly();
			frame = requestAnimationFrame(tick);
			if (stage.clock < due) {
				return;
			}
		}
		stage.night = isNight();
		act.move(owed);
		owed = 0;
		act.draw();
		const wait = act.rest();
		const shifts = Math.abs(aim.x - now.x) + Math.abs(aim.y - now.y);
		if (act.fly) {
			due = wait > 0 ? stage.clock + Math.max(SHORTEST_REST, wait) : 0;
			return;
		}
		if (wait <= 0 || shifts > 0.002) {
			frame = requestAnimationFrame(tick);
			return;
		}
		last = performance.now();
		nap = window.setTimeout(wake, Math.max(50, wait * 1000 + 20));
	}

	const onPointer = (event: PointerEvent) => {
		if (event.pointerType === "touch") {
			return;
		}
		aim.x = (event.clientX / window.innerWidth) * 2 - 1;
		aim.y = (event.clientY / window.innerHeight) * 2 - 1;
		wake();
	};
	const onScroll = () => {
		const box = root.getBoundingClientRect();
		const middle = (box.top + box.height / 2) / window.innerHeight;
		aim.y = Math.max(-1, Math.min(1, middle * 2 - 1));
		wake();
	};
	const resize = new ResizeObserver(fit);

	const open = async () => {
		await Promise.all([layersOf(root), act.load?.()]);
		ready = true;
		fit();
		root.dataset.ready = "";
		act.open();
		wake();
	};

	return {
		pause: () => {
			playing = false;
			window.cancelAnimationFrame(frame);
			window.clearTimeout(nap);
			frame = 0;
			nap = 0;
			resize.disconnect();
			window.removeEventListener("pointermove", onPointer);
			window.removeEventListener("scroll", onScroll, true);
		},
		play: () => {
			playing = true;
			if (canvas) {
				resize.observe(canvas);
			}
			window.addEventListener("pointermove", onPointer, { passive: true });
			if (touch) {
				window.addEventListener("scroll", onScroll, {
					capture: true,
					passive: true,
				});
			}
			if (opened) {
				wake();
			} else {
				opened = true;
				// The still picture stays when a layer cannot load.
				open().catch(() => undefined);
			}
		},
	};
}

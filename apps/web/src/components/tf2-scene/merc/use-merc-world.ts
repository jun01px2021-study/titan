"use client";

import {
	hasWebGL,
	onContextLost,
	type TeamId,
	type TfClass,
} from "@hype/tf-stage";
import {
	type RefObject,
	useEffect,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import {
	isLite,
	prefersReducedMotion,
	subscribeReducedMotion,
} from "@/lib/a11y";
import { createMercWorld, type MercWorld } from "./merc-world";
import type { TrailLook } from "./trail";

/** Loading the map, running live, or drawing the flat strip instead. */
export type MercStatus = "flat" | "live" | "loading" | "waiting";

/** Devices with this much memory or less (GB) get the flat strip, and so does
 * low performance mode. */
const SMALL_MEMORY = 4;

export function canRun3d(): boolean {
	const memory = (navigator as Navigator & { deviceMemory?: number })
		.deviceMemory;
	return (
		!isLite() && hasWebGL() && !(memory !== undefined && memory <= SMALL_MEMORY)
	);
}

function useReducedMotion(): boolean {
	return useSyncExternalStore(
		subscribeReducedMotion,
		prefersReducedMotion,
		() => false
	);
}

/** Whether the element is on screen and the tab is showing. */
export function useOnScreen(target: RefObject<HTMLElement | null>): boolean {
	const [inView, setInView] = useState(false);
	const [shown, setShown] = useState(true);
	useEffect(() => {
		const element = target.current;
		if (!element) {
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => setInView(entries.at(-1)?.isIntersecting === true),
			{ rootMargin: "120px" }
		);
		observer.observe(element);
		const update = () => setShown(document.visibilityState === "visible");
		update();
		document.addEventListener("visibilitychange", update);
		return () => {
			observer.disconnect();
			document.removeEventListener("visibilitychange", update);
		};
	}, [target]);
	return inView && shown;
}

export function useMercWorld(options: {
	canvas: RefObject<HTMLCanvasElement | null>;
	cls: TfClass;
	/** An emote's sprite URL, shown over his head. */
	emote?: string | null;
	frame: RefObject<HTMLElement | null>;
	look: TrailLook;
	team: TeamId;
}): MercStatus {
	const { canvas, cls, frame, team } = options;
	const { color, type } = options.look;
	const sprite = options.look.sprite ?? null;
	const tint = options.look.tint ?? null;
	const emote = options.emote ?? null;
	const [status, setStatus] = useState<MercStatus>("waiting");
	const [world, setWorld] = useState<MercWorld | null>(null);
	const onScreen = useOnScreen(frame);
	const reduced = useReducedMotion();
	const latest = useRef({ cls, look: { color, sprite, tint, type }, team });
	latest.current = { cls, look: { color, sprite, tint, type }, team };
	const still = useRef(reduced);
	still.current = reduced;
	const started = useRef<boolean>(false);
	const alive = useRef<boolean>(true);
	useEffect(() => {
		alive.current = true;
		return () => {
			alive.current = false;
		};
	}, []);

	// Load once, the first time the scene comes on screen.
	useEffect(() => {
		if (started.current || !onScreen) {
			return;
		}
		started.current = true;
		if (!canRun3d()) {
			setStatus("flat");
			return;
		}
		const element = canvas.current;
		if (!element) {
			return;
		}
		setStatus("loading");
		const start = latest.current;
		createMercWorld(element, {
			look: start.look,
			pick: { cls: start.cls, team: start.team },
		})
			.then((made) => {
				if (!alive.current) {
					made.dispose();
					return;
				}
				setWorld(made);
				setStatus("live");
			})
			.catch(() => setStatus("flat"));
	}, [canvas, onScreen]);

	useEffect(
		() => () => {
			world?.dispose();
		},
		[world]
	);

	// Without its graphics the scene draws nothing: the flat strip takes over.
	useEffect(() => {
		const element = canvas.current;
		if (!(world && element)) {
			return;
		}
		return onContextLost(element, () => {
			setWorld(null);
			setStatus("flat");
		});
	}, [canvas, world]);

	// Fit the drawing to the frame. A new size empties the canvas, so the
	// scene is drawn again at once, or it would blink.
	useEffect(() => {
		const element = canvas.current;
		if (!(world && element)) {
			return;
		}
		const observer = new ResizeObserver(() => {
			world.resize(element.clientWidth, element.clientHeight);
			if (still.current) {
				world.layStill();
			} else {
				world.draw(0);
			}
		});
		observer.observe(element);
		return () => observer.disconnect();
	}, [canvas, world]);

	useEffect(() => {
		if (!world) {
			return;
		}
		let live = true;
		world
			.setTrail({ color, sprite, tint, type })
			.then(() => live && still.current && world.layStill())
			.catch(() => undefined);
		return () => {
			live = false;
		};
	}, [color, sprite, tint, type, world]);

	useEffect(() => {
		if (!world) {
			return;
		}
		let live = true;
		world
			.setEmote(emote)
			.then(() => live && still.current && world.layStill())
			.catch(() => undefined);
		return () => {
			live = false;
		};
	}, [emote, world]);

	useEffect(() => {
		if (!world) {
			return;
		}
		let live = true;
		world
			.setMerc({ cls, team })
			.then(() => live && still.current && world.layStill())
			.catch(() => undefined);
		return () => {
			live = false;
		};
	}, [cls, team, world]);

	// Run while on screen; with reduced motion, one still frame.
	useEffect(() => {
		if (!world) {
			return;
		}
		if (reduced) {
			world.layStill();
			return;
		}
		if (!onScreen) {
			return;
		}
		let handle = 0;
		let last = performance.now();
		const tick = (time: number) => {
			world.draw((time - last) / 1000);
			last = time;
			handle = requestAnimationFrame(tick);
		};
		handle = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(handle);
	}, [onScreen, reduced, world]);

	return status;
}

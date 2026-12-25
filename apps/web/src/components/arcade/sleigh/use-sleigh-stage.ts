"use client";

/**
 * What draws the game on the page's canvas: the 3D town (sleigh-3d-world.ts),
 * or the flat one (sleigh-flat.ts) in low performance mode and where WebGL or
 * a model is missing. Both show the same game.
 */
import { hasWebGL } from "@hype/tf-stage";
import { type RefObject, useEffect, useRef, useState } from "react";

import { useStill3d } from "@/hooks/use-lite";
import { prefersReducedMotion } from "@/lib/a11y";
import { onCanvas, type SleighCanvas } from "./sleigh-painter";

/** The 3D town may take this long, then the flat one is there. */
const WAIT_MS = 12_000;
/** A screen whose short side is less than this is drawn as a phone's. */
const PHONE = 640;

export interface SleighStage {
	/** The canvas; `flat` is its key, as one canvas is only ever 2D or 3D. */
	canvas: RefObject<HTMLCanvasElement | null>;
	flat: boolean;
	/** Low performance mode: the player may still ask for 3D. */
	offer: boolean;
	/** Null while the town is loaded. */
	painter: SleighCanvas | null;
	show: () => void;
	/** The player asked for less motion: nothing flies by itself. */
	still: boolean;
}

async function makePainter(
	canvas: HTMLCanvasElement,
	flat: boolean,
	reducedMotion: boolean
): Promise<SleighCanvas> {
	if (flat) {
		const { createSleighFlat } = await import("./sleigh-flat");
		return onCanvas(createSleighFlat(canvas));
	}
	const { createSleighWorld } = await import("./sleigh-3d-world");
	const town = await createSleighWorld(canvas, {
		phone: Math.min(window.innerWidth, window.innerHeight) < PHONE,
		reducedMotion,
	});
	return onCanvas(town);
}

export function useSleighStage(): SleighStage {
	const canvas = useRef<HTMLCanvasElement>(null);
	const { hold, offer, show } = useStill3d();
	const [failed, setFailed] = useState(false);
	const [painter, setPainter] = useState<SleighCanvas | null>(null);
	const [still, setStill] = useState(false);
	const flat = offer || failed;
	// Nobody knows about low performance mode before the page is up.
	const waiting = hold && !offer;

	useEffect(() => {
		const node = canvas.current;
		if (waiting || !node) {
			return;
		}
		const reduced =
			prefersReducedMotion() || node.closest("[data-quiet]") !== null;
		setStill(reduced);
		if (!(flat || hasWebGL())) {
			setFailed(true);
			return;
		}
		let gone = false;
		let made: SleighCanvas | null = null;
		const fail = (error: unknown) => {
			if (!(gone || flat)) {
				console.warn("The sleigh run stays flat:", error);
				setFailed(true);
			}
		};
		const lost = () => fail("the graphics card let go of the town");
		node.addEventListener("webglcontextlost", lost);
		const timer = setTimeout(() => {
			if (!made) {
				fail("the town took too long to load");
			}
		}, WAIT_MS);
		makePainter(node, flat, reduced)
			.then((next) => {
				made = next;
				if (gone) {
					next.dispose();
				} else {
					setPainter(next);
				}
			})
			.catch(fail);
		return () => {
			gone = true;
			clearTimeout(timer);
			node.removeEventListener("webglcontextlost", lost);
			made?.dispose();
			setPainter(null);
		};
	}, [flat, waiting]);

	// Fits the picture into its box, also when a phone is turned.
	useEffect(() => {
		const box = canvas.current?.parentElement;
		if (!(painter && box)) {
			return;
		}
		let now = "";
		const fit = () => {
			const { clientHeight, clientWidth } = box;
			const size = `${clientWidth} ${clientHeight}`;
			// The observer calls once at the start too, and a canvas that is
			// given its own size again goes blank.
			if (size !== now) {
				now = size;
				painter.frame(clientWidth, clientHeight);
			}
		};
		fit();
		const watch = new ResizeObserver(fit);
		watch.observe(box);
		return () => watch.disconnect();
	}, [painter]);

	return { canvas, flat, offer, painter, show, still };
}

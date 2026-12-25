"use client";

/**
 * The 3D field of a fight (defence-3d-world.ts) on the page's canvas: when it
 * may start, how it fits, and when it draws. Until it is up, in low
 * performance mode and where WebGL or a model is missing, the flat field
 * stands in for it and the game plays the same.
 */
import { hasWebGL } from "@hype/tf-stage";
import { useTheme } from "next-themes";
import { type RefObject, useEffect, useRef, useState } from "react";

import { useStill3d } from "@/hooks/use-lite";
import { prefersReducedMotion } from "@/lib/a11y";
import type { FarmTheme } from "../farm-3d-world";
import type { CropPictures } from "./defence-3d-pictures";
import type { DefenceWorld } from "./defence-3d-world";
import type { DefenceView } from "./defence-loop";

/** False puts the flat field back for everyone; `?field=3d` still shows the 3D one. */
const ON = true;
/** The fight waits this long for the 3D field, then starts on the flat one. */
const WAIT_MS = 12_000;
/** A screen less wide than this is drawn as a phone's. */
const PHONE = 640;

export type FieldMode = "flat" | "loading" | "up";

export interface Field3d {
	canvas: RefObject<HTMLCanvasElement | null>;
	/** The canvas belongs on the page. */
	drawn: boolean;
	mode: FieldMode;
	/** Low performance mode: the player may still ask for 3D. */
	offer: boolean;
	pictures: CropPictures;
	show: () => void;
	/** The CSS transform that lays the tiles on the ground. */
	tiles: string | null;
}

const NO_PICTURES: CropPictures = {};

const wanted = () =>
	ON || new URLSearchParams(window.location.search).get("field") === "3d";

export function useDefence3d(view: DefenceView): Field3d {
	const canvas = useRef<HTMLCanvasElement>(null);
	const { hold, offer, show } = useStill3d();
	const { resolvedTheme } = useTheme();
	const theme: FarmTheme = resolvedTheme === "light" ? "day" : "night";
	// A fight only ever starts in the browser, with a press.
	const [able] = useState(() => wanted() && hasWebGL());
	const [failed, setFailed] = useState(false);
	const [late, setLate] = useState(false);
	const [tiles, setTiles] = useState<string | null>(null);
	const [world, setWorld] = useState<DefenceWorld | null>(null);
	const now = useRef({ theme });
	const lit = useRef<FarmTheme | null>(null);
	now.current = { theme };
	const drawn = able && !hold && !failed;

	useEffect(() => {
		const node = canvas.current;
		if (!(drawn && node)) {
			return;
		}
		let gone = false;
		let made: DefenceWorld | null = null;
		const fail = (error: unknown) => {
			console.warn("Farm defence stays flat:", error);
			if (!gone) {
				setFailed(true);
			}
		};
		const lost = () => fail("the graphics card let go of the field");
		node.addEventListener("webglcontextlost", lost);
		const timer = setTimeout(() => setLate(true), WAIT_MS);
		const first = now.current.theme;
		const reducedMotion =
			prefersReducedMotion() || node.closest("[data-quiet]") !== null;
		import("./defence-3d-world")
			.then(({ createDefenceWorld }) =>
				createDefenceWorld(node, {
					phone: window.innerWidth < PHONE,
					reducedMotion,
					theme: first,
				})
			)
			.then((next) => {
				made = next;
				if (gone) {
					next.dispose();
					return;
				}
				lit.current = first;
				setWorld(next);
			})
			.catch(fail);
		return () => {
			gone = true;
			clearTimeout(timer);
			node.removeEventListener("webglcontextlost", lost);
			made?.dispose();
			setTiles(null);
			setWorld(null);
		};
	}, [drawn]);

	// Fits the field into its box, and the tiles onto the field.
	useEffect(() => {
		const box = canvas.current?.parentElement;
		if (!(world && box)) {
			return;
		}
		const fit = () => setTiles(world.frame(box.clientWidth, box.clientHeight));
		fit();
		const watch = new ResizeObserver(fit);
		watch.observe(box);
		return () => watch.disconnect();
	}, [world]);

	// Draws only while it can be seen.
	useEffect(() => {
		const node = canvas.current;
		if (!(world && node)) {
			return;
		}
		let seen = true;
		const update = () => world.run(seen && !document.hidden);
		const watch = new IntersectionObserver((entries) => {
			seen = entries.at(-1)?.isIntersecting ?? true;
			update();
		});
		watch.observe(node);
		document.addEventListener("visibilitychange", update);
		update();
		return () => {
			watch.disconnect();
			document.removeEventListener("visibilitychange", update);
			world.run(false);
		};
	}, [world]);

	useEffect(() => {
		world?.set(view);
	}, [view, world]);

	useEffect(() => {
		if (!world || lit.current === theme) {
			return;
		}
		lit.current = theme;
		world.setTheme(theme).catch((error: unknown) => {
			console.warn("Farm defence stays flat:", error);
			setFailed(true);
		});
	}, [theme, world]);

	let mode: FieldMode = "flat";
	if (world && tiles) {
		mode = "up";
	} else if (drawn && !late) {
		mode = "loading";
	}
	return {
		canvas,
		drawn,
		mode,
		offer: able && offer,
		pictures: world?.pictures ?? NO_PICTURES,
		show,
		tiles,
	};
}

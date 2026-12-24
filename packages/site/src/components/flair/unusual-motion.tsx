"use client";

import type { DrawnEffect } from "@hype/contracts/drawn-effects";
import { useEffect } from "react";

import { useLite } from "@/hooks/use-lite";
import { useOnScreen } from "@/hooks/use-on-screen";
import { prefersReducedMotion } from "@/lib/a11y";

/** Starts TF2's own effect, or one we drew ourselves, with only its own code. */
const player = async (effect: DrawnEffect | number) => {
	if (typeof effect === "string") {
		const { playDrawn } = await import("./unusual-drawn");
		return (box: HTMLElement) => playDrawn(box, effect);
	}
	const { playParticles } = await import("./unusual-particles");
	return (box: HTMLElement) => playParticles(box, effect);
};

/**
 * A worn Unusual in motion over its still (unusual-art.tsx), for the large
 * avatar of a profile. It loads and plays only on screen, and gives everything
 * back when it leaves. With reduced motion or low performance mode the still
 * stays.
 */
export function UnusualMotion({ effect }: { effect: DrawnEffect | number }) {
	const lite = useLite();
	const { onScreen, ref } = useOnScreen<HTMLSpanElement>();
	useEffect(() => {
		const box = ref.current;
		if (!(box && onScreen) || lite !== false || prefersReducedMotion()) {
			return;
		}
		let gone = false;
		let stop: (() => void) | null = null;
		player(effect)
			.then((play) => {
				if (!gone) {
					stop = play(box);
				}
			})
			.catch(() => undefined);
		return () => {
			gone = true;
			stop?.();
		};
	}, [effect, lite, onScreen, ref]);
	return <span className="flair-unusual-motion" ref={ref} />;
}

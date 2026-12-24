"use client";

import { useEffect } from "react";

import { useLite } from "@/hooks/use-lite";
import { useOnScreen } from "@/hooks/use-on-screen";
import { prefersReducedMotion } from "@/lib/a11y";

/**
 * A worn Unusual in motion over its still (unusual-art.tsx), for the large
 * avatar of a profile. It loads and plays only on screen, and gives everything
 * back when it leaves. With reduced motion or low performance mode the still
 * stays.
 */
export function UnusualMotion({ effect }: { effect: number }) {
	const lite = useLite();
	const { onScreen, ref } = useOnScreen<HTMLSpanElement>();
	useEffect(() => {
		const box = ref.current;
		if (!(box && onScreen) || lite !== false || prefersReducedMotion()) {
			return;
		}
		let gone = false;
		let stop: (() => void) | null = null;
		import("./unusual-particles")
			.then(({ playParticles }) => {
				if (!gone) {
					stop = playParticles(box, effect);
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

"use client";

import {
	type FocusEvent,
	type PointerEvent,
	useState,
	useSyncExternalStore,
} from "react";
import { prefersReducedMotion, subscribeReducedMotion } from "@/lib/a11y";

const noReducedMotion = () => false;

/** True when nothing may move (lib/a11y.ts), live; false on the server. */
export function useReducedMotion(): boolean {
	return useSyncExternalStore(
		subscribeReducedMotion,
		prefersReducedMotion,
		noReducedMotion
	);
}

/**
 * What a carousel driven by the step player keeps: which slide is up, whether
 * it plays, and whether it is held for a moment. One rule for every carousel
 * on the site:
 * - it plays on its own until the visitor presses pause, and then stays paused
 *   (`autoPlay: false` for slides somebody opened to read: they press play);
 * - it waits while the pointer is over it or the keyboard focus is inside it
 *   (spread `bind` on the element that wraps the slides and the player);
 * - with reduced motion it never moves by itself (the player sees to that).
 * A hidden tab needs no rule: the player runs on animation frames, and a
 * hidden tab gets none.
 */
export function useCarousel(
	count: number,
	{ autoPlay = true }: { autoPlay?: boolean } = {}
) {
	const [step, setStep] = useState(0);
	const [playing, setPlaying] = useState(autoPlay);
	const [hovered, setHovered] = useState(false);
	const [focused, setFocused] = useState(false);

	return {
		/** The slide that is up: `step` kept inside the slides there are. */
		at: count > 0 ? Math.min(step, count - 1) : 0,
		bind: {
			onBlur: (event: FocusEvent<HTMLElement>) => {
				if (!event.currentTarget.contains(event.relatedTarget)) {
					setFocused(false);
				}
			},
			// A click leaves focus on what was clicked: only the keyboard holds.
			onFocus: (event: FocusEvent<HTMLElement>) => {
				setFocused(event.target.matches(":focus-visible"));
			},
			onPointerEnter: (event: PointerEvent<HTMLElement>) => {
				if (event.pointerType === "mouse") {
					setHovered(true);
				}
			},
			onPointerLeave: () => setHovered(false),
		},
		hold: hovered || focused,
		playing,
		setPlaying,
		setStep,
	};
}

export type Carousel = ReturnType<typeof useCarousel>;

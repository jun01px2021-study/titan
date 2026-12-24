"use client";

import { useOnScreen } from "@/hooks/use-on-screen";

import { EffectArt } from "./art";

/**
 * A profile effect over the header or the player card. It plays only while
 * that is on screen (IntersectionObserver); scrolled away, its particles are
 * paused.
 */
export function ProfileEffect({ id }: { id: string }) {
	const { onScreen, ref } = useOnScreen<HTMLSpanElement>();
	return (
		<span className="pointer-events-none absolute inset-0" ref={ref}>
			<EffectArt id={id} onScreen={onScreen} />
		</span>
	);
}

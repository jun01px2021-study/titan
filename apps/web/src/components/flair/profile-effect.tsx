"use client";

import { useRef } from "react";

import { EffectArt } from "@/components/flair/art";
import { useOnScreen } from "./use-on-screen";

/**
 * A profile effect over the header. It plays only while the header is on
 * screen (IntersectionObserver); scrolled away, its particles are paused.
 */
export function ProfileEffect({ id }: { id: string }) {
	const ref = useRef<HTMLSpanElement>(null);
	const onScreen = useOnScreen(ref);
	return (
		<span className="pointer-events-none absolute inset-0" ref={ref}>
			<EffectArt id={id} onScreen={onScreen} />
		</span>
	);
}

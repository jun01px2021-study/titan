"use client";

import { cn } from "@hype/ui/lib/utils";
import { useEffect } from "react";

import { useLite } from "@/hooks/use-lite";
import { useOnScreen } from "@/hooks/use-on-screen";
import { prefersReducedMotion } from "@/lib/a11y";

/**
 * An Unusual effect (#1449) playing behind something (#1724): the game's own
 * particles on a clear layer that fills the nearest positioned box, framed so
 * the whole effect fits it. It loads (three.js with it) only while it is on
 * screen and gives everything back when it leaves. With `still`, reduced
 * motion or low performance mode it is one frame that stands still. An effect
 * the site has no file for, or a browser without WebGL, draws nothing.
 */
export function UnusualBackdrop({
	className,
	effectId,
	still = false,
}: {
	className?: string;
	/** TF2's effect id (`UnusualEffectView.id`). */
	effectId: number;
	still?: boolean;
}) {
	const lite = useLite();
	const { onScreen, ref } = useOnScreen<HTMLSpanElement>();
	useEffect(() => {
		const box = ref.current;
		if (!(box && onScreen) || lite === null) {
			return;
		}
		const moving = !(still || lite || prefersReducedMotion());
		let gone = false;
		let stop: (() => void) | null = null;
		import("./unusual-backdrop-stage")
			.then(({ playBackdrop }) => {
				if (!gone) {
					stop = playBackdrop(box, effectId, moving);
				}
			})
			.catch(() => undefined);
		return () => {
			gone = true;
			stop?.();
		};
	}, [effectId, lite, onScreen, ref, still]);
	return (
		<span
			aria-hidden
			className={cn(
				"pointer-events-none absolute inset-0 block overflow-hidden",
				className
			)}
			ref={ref}
		/>
	);
}

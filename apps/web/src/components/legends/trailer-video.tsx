"use client";

import { useMediaQuery } from "@hype/ui/hooks/use-media-query";
import { useEffect, useRef, useState } from "react";

import { useReached } from "@/components/worn-look/use-reached";
import { whenUsable } from "@/lib/when-usable";

/**
 * The update trailer's player: phones get the small cut, wider screens the
 * large one. One `src`, not a <source media="…">: Chrome never lets go of
 * that one, and it held every front page a visitor had left (#1819).
 *
 * The still waits until the page has loaded or the player is near the screen:
 * in the served page it came in at the same time as the stylesheet, which kept
 * a phone's first picture waiting (#1459). The player is black until then.
 */
export function TrailerVideo({
	className,
	labelledBy,
	large,
	poster,
	small,
}: {
	className: string;
	/** The id of the heading that names the film. */
	labelledBy: string;
	large: string;
	poster: string;
	small: string;
}) {
	const phone = useMediaQuery("(max-width: 760px)");
	const player = useRef<HTMLVideoElement>(null);
	const reached = useReached(player);
	const [loaded, setLoaded] = useState(false);
	useEffect(() => whenUsable(() => setLoaded(true)), []);
	return (
		// biome-ignore lint/a11y/useMediaCaption: no one speaks in the trailer; every word in it is a title on screen, over music
		<video
			aria-labelledby={labelledBy}
			className={className}
			controls
			height={1080}
			playsInline
			poster={reached || loaded ? poster : undefined}
			preload="none"
			ref={player}
			src={phone ? small : large}
			width={1920}
		/>
	);
}

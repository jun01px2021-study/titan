"use client";

import { useMediaQuery } from "@hype/ui/hooks/use-media-query";

/**
 * The update trailer's player: phones get the small cut, wider screens the
 * large one. One `src`, not a <source media="…">: Chrome never lets go of
 * that one, and it held every front page a visitor had left (#1819).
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
	return (
		// biome-ignore lint/a11y/useMediaCaption: no one speaks in the trailer; every word in it is a title on screen, over music
		<video
			aria-labelledby={labelledBy}
			className={className}
			controls
			height={1080}
			playsInline
			poster={poster}
			preload="none"
			src={phone ? small : large}
			width={1920}
		/>
	);
}

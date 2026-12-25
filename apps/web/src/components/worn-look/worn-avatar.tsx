import { cn } from "@hype/ui/lib/utils";

import { backdropById, backdropSlug } from "./backdrops";

/**
 * A player's in-game look as their avatar: the team wall, the backdrop they
 * wear (if any) and the saved picture of the look on top. The picture is
 * see-through and never changes with the backdrop, so a new backdrop costs
 * no new render and no call to Steam.
 *
 * A moving backdrop plays in both contexts (#1996). `shape` "tile" is the rounded square of item tiles.
 */
export function WornAvatar({
	backdrop,
	className,
	context = "list",
	figure = "bust",
	name,
	shape = "circle",
	size = 40,
	still,
	team = "red",
}: {
	/** Id of the worn backdrop item; none or unknown shows the team wall. */
	backdrop?: string | null;
	className?: string;
	context?: "list" | "profile";
	/** What `still` is: a bust with room around it, or one cut to the frame. */
	figure?: "bust" | "cut";
	/** The player's name, for the picture's description. Empty: decorative. */
	name?: string;
	shape?: "circle" | "tile";
	/** Width and height in px; leave to `className` with 0. */
	size?: number;
	/** The picture of the look (see-through); null while it is drawn. */
	still: string | null;
	team?: "red" | "blu";
}) {
	const item = backdropById(backdrop);
	return (
		<span
			className={cn("worn-avatar", className)}
			data-figure={figure}
			data-flair-context={context}
			data-shape={shape}
			data-team={team}
			style={size ? { height: size, width: size } : undefined}
		>
			{item ? (
				<span
					aria-hidden="true"
					className={cn(
						"flair-backdrop",
						`flair-backdrop--${backdropSlug(item.id)}`,
						item.animated && "flair-anim"
					)}
					data-flair-art=""
				/>
			) : null}
			{still ? (
				// biome-ignore lint/performance/noImgElement: a saved render at a fixed size, or one drawn in this browser.
				<img
					alt={name ? `${name}'s in-game look` : ""}
					decoding="async"
					draggable={false}
					height={320}
					loading="lazy"
					src={still}
					width={320}
				/>
			) : null}
		</span>
	);
}

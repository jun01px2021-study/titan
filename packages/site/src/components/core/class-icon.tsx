import { cn } from "@hype/ui/lib/utils";

import type { TfClass } from "@/lib/class-avatar";
import { siteArt } from "@/lib/platform";

/** A thin light edge: Soldier, Demoman and Spy are dark grey drawings. */
const EDGE = "drop-shadow-[0_0_1px_rgb(255_255_255/0.75)]";
const EDGE_IN_DARK = "dark:drop-shadow-[0_0_1px_rgb(255_255_255/0.75)]";

/**
 * A class as TF2's scoreboard draws it (`hud/tf2/leaderboard/<class>.webp`,
 * 64px): the one mark for "this class" on the website and in the launcher.
 * The drawings carry their own colours, so a text colour has no effect. They
 * are 64px files, so show them small: 48px at most.
 *
 * It is decorative next to a text that says the class; `named` gives it the
 * class name where nothing else does. `onDark` is for a surface that is dark
 * in the light theme too.
 */
export function ClassIcon({
	tfClass,
	className,
	named = false,
	onDark = false,
}: {
	tfClass: TfClass;
	className?: string;
	named?: boolean;
	onDark?: boolean;
}) {
	return (
		// biome-ignore lint/performance/noImgElement: a 2 KB static icon, drawn by the launcher too, which has no next/image
		<img
			alt={named ? tfClass.charAt(0).toUpperCase() + tfClass.slice(1) : ""}
			className={cn(
				"block size-5 shrink-0 object-contain",
				onDark ? EDGE : EDGE_IN_DARK,
				className
			)}
			decoding="async"
			draggable={false}
			height={64}
			src={siteArt(`/hud/tf2/leaderboard/${tfClass}.webp`)}
			width={64}
		/>
	);
}

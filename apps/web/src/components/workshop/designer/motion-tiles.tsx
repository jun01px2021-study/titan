"use client";

import { THEME_MOTIONS, type ThemeMotion } from "@hype/contracts/theme-look";
import type { ReactNode } from "react";

import { PickTile } from "@/components/theme-designer/pick-tile";

const NAMES: Readonly<Record<ThemeMotion, string>> = {
	fog: "Fog",
	none: "None",
	snow: "Snow",
	sparks: "Sparks",
	stars: "Stars",
};

/**
 * The four light effects as tiles, on a nameplate of the player's own (#1630).
 * `draw` shows one of them.
 */
export function MotionTiles({
	className,
	draw,
	onPick,
	value,
}: {
	/** Classes of each tile's picture. */
	className?: string;
	draw: (motion: ThemeMotion) => ReactNode;
	onPick: (motion: ThemeMotion) => void;
	/** Null while the plate has another effect. */
	value: ThemeMotion | null;
}) {
	return THEME_MOTIONS.map((motion) => (
		<PickTile
			className={className}
			key={motion}
			label={NAMES[motion]}
			onPick={() => onPick(motion)}
			selected={value === motion}
		>
			{draw(motion)}
		</PickTile>
	));
}

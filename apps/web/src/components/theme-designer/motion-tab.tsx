"use client";

import {
	THEME_MOTIONS,
	type ThemeLook,
	type ThemeMotion,
} from "@hype/contracts/theme-look";
import { cn } from "@hype/ui/lib/utils";

import { DesignScene } from "@/components/flair/theme-scene";

import { PickTile } from "./pick-tile";
import type { Designer, Working } from "./use-designer";

const LABELS: Readonly<Record<ThemeMotion, string>> = {
	fog: "Fog",
	none: "None",
	snow: "Snow",
	sparks: "Sparks",
	stars: "Stars",
};

/** The effect in the colors on show: a tile has no light and dark of its own. */
function tileLook(look: ThemeLook, motion: ThemeMotion, dark: boolean) {
	const { scene } = look;
	if (scene.kind !== "blend") {
		return { ...look, motion };
	}
	const blend = dark ? scene.night : scene.day;
	return { ...look, motion, scene: { ...scene, day: blend, night: blend } };
}

/** What moves over the scene, each tile on the member's own scene. */
export function MotionTab({
	dark,
	designer,
	working,
}: {
	dark: boolean;
	designer: Designer;
	working: Working;
}) {
	const { look } = working;
	return (
		<div className={cn("grid grid-cols-2 gap-3", dark && "dark")}>
			{THEME_MOTIONS.map((motion) => (
				<PickTile
					// The scene is fixed to the window; a tile that is its own layer holds it.
					className="[&_.theme-scene::after]:hidden! isolate transform-gpu [contain:paint]"
					key={motion}
					label={LABELS[motion]}
					onPick={() => designer.setLook((old) => ({ ...old, motion }))}
					selected={look.motion === motion}
				>
					<DesignScene look={tileLook(look, motion, dark)} />
				</PickTile>
			))}
		</div>
	);
}

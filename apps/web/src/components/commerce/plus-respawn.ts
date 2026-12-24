// The Titan+ respawn effects (titan-cosmetics/respawn.sp, !re): a particle
// effect at your feet each time you spawn. The effects the preview can draw
// are in plus-respawn-effects.ts, loaded with the preview only.
import { type AttachedEffect, FEET } from "@/components/worn-look/look";
import type { TfClass } from "@/lib/class-avatar";

import { LOST_FX_BASE } from "./plus-lost";

/** How long respawn.sp keeps the effect before it takes it away. */
export const RESPAWN_SECONDS = 7;

/** How many Titan+ effects the !re menu has; the preview draws some of them. */
export const RESPAWN_TOTAL = 271;

export interface RespawnLook {
	/** The effect, by its fx file id. */
	effect: number;
	/** Goes up by one each time the effect is played again. */
	play: number;
	tfClass: TfClass;
}

/** Hellish Inferno. */
export const RESPAWN_START: RespawnLook = {
	effect: 3013,
	play: 0,
	tfClass: "soldier",
};

/** The effect on the figure, played once from its start. */
export const respawnEffects = ({
	effect,
	play,
}: RespawnLook): AttachedEffect[] => [
	{
		attachment: FEET,
		base: LOST_FX_BASE,
		id: effect,
		once: { play, seconds: RESPAWN_SECONDS },
	},
];

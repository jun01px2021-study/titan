// The Titan+ lost trails (titan-plus/lost.sp, !lt): a particle effect on up
// to six points of your merc, each parented to the class model's attachment
// the plugin names, and an unusual taunt effect around you as the seventh. The
// effects the preview can draw are in plus-lost-effects.ts and, for the
// seventh, plus-respawn-effects.ts, loaded with the preview only.
import { type AttachedEffect, FEET } from "@/components/worn-look/look";
import type { TfClass } from "@/lib/class-avatar";

/**
 * lost.sp's six particle points, in its order (g_sLostAttachments), and its
 * special point, which stands where you stand.
 */
export const LOST_POINTS = [
	{ attachment: "foot_L", label: "Left foot" },
	{ attachment: "foot_R", label: "Right foot" },
	{ attachment: "weapon_bone_L", label: "Left hand" },
	{ attachment: "weapon_bone", label: "Right hand" },
	{ attachment: "flag", label: "Back" },
	{ attachment: "head", label: "Head" },
	{ attachment: FEET, label: "Special" },
] as const;

export type LostPoint = (typeof LOST_POINTS)[number]["attachment"];

/** The effect on each point, by its fx file id; a point left out has none. */
export type LostLook = Partial<Record<LostPoint, number>>;

/**
 * The classes whose models have the hand attachments. The other five have
 * none, so the plugin skips those points on them and the preview draws
 * nothing there either.
 */
export const LOST_HAND_CLASSES: ReadonlySet<TfClass> = new Set<TfClass>([
	"scout",
	"soldier",
	"pyro",
	"spy",
]);

/** The folder of the exported effects (its fx/<id>.json). */
export const LOST_FX_BASE = "/assets/tf2/fx-all/";

/** Burning Flames on both feet. */
export const LOST_START: LostLook = { foot_L: 13, foot_R: 13 };

/** The class that shows every point. */
export const LOST_START_CLASS: TfClass = "scout";

/** A look as effects on the figure's attachments. */
export function lostEffects(look: LostLook): AttachedEffect[] {
	return LOST_POINTS.flatMap(({ attachment }) => {
		const id = look[attachment];
		return id ? [{ attachment, base: LOST_FX_BASE, id }] : [];
	});
}

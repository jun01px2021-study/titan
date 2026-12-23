// Which TF2 animation or effect shows a Wardrobe item. Most stances and the
// taunt are clips every class has (packages/tf-stage's clip library), so they
// can be tried on all nine (./wardrobe-acts.ts). Three clips are only on the posing Soldier
// (components/worn-look/sample-looks.ts), and the effects burn on his look.

import type { WardrobeItemDto } from "@hype/contracts/wardrobe";
import type { MercSpec } from "@hype/tf-stage";
import type { WornModels } from "@/components/worn-look/look";
import {
	type SampleClip,
	sampleLook,
	samplePose,
} from "@/components/worn-look/sample-looks";
import type { TfClass } from "@/lib/class-avatar";

import { WARDROBE_ACTS, WARDROBE_EFFECTS } from "./wardrobe-acts";

/** Clips only the posing Soldier has. */
const POSES: Record<string, { clip: SampleClip; hold?: number }> = {
	"avatar-laugh": { clip: "laugh" },
	"stance-5": { clip: "clap", hold: 0.4 },
	"stance-6": { clip: "salute", hold: 0.5 },
};

/** The merc in an item's animation, empty-handed; null for an item that is
 * drawn as a worn look (`wardrobeModels`). */
export function wardrobeMerc(
	item: WardrobeItemDto,
	cls: TfClass,
	team: "red" | "blu"
): MercSpec | null {
	const act = WARDROBE_ACTS[item.id];
	return act ? { act, cls, team } : null;
}

/**
 * How the figure moves when left alone. It opens facing the viewer and sways
 * a little; a drag turns it and it eases back. A taunt plays its clip without
 * turning.
 */
export const wardrobeTurn = (item: WardrobeItemDto): "sway" | "none" =>
	item.kind === "taunt" ? "none" : "sway";

/** The worn look for an effect or a Soldier's clip, or null when an item has
 * none: `wardrobeMerc` draws it, or it keeps its picture. */
export function wardrobeModels(
	item: WardrobeItemDto,
	tfClass: TfClass,
	team: "red" | "blu"
): WornModels | null {
	const effect = WARDROBE_EFFECTS[item.id];
	if (effect !== undefined) {
		return sampleLook(tfClass, team, true, effect);
	}
	const pose = POSES[item.id];
	return pose ? samplePose(team, pose.clip, pose.hold) : null;
}

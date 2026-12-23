// Which TF2 animation or effect shows a Wardrobe item, on any of the nine
// classes. Stances, the taunt and the animated avatar are clips every class has
// (packages/tf-stage's clip library, ./wardrobe-acts.ts); the effects burn on a
// dressed sample look (components/worn-look/sample-looks.ts).

import type { WardrobeItemDto } from "@hype/contracts/wardrobe";
import type { MercSpec } from "@hype/tf-stage";
import type { WornModels } from "@/components/worn-look/look";
import { sampleLook } from "@/components/worn-look/sample-looks";
import type { TfClass } from "@/lib/class-avatar";

import { WARDROBE_EFFECTS, wardrobeAct } from "./wardrobe-acts";

/** The merc in an item's animation, empty-handed; null for an item that is
 * drawn as a worn look (`wardrobeModels`). */
export function wardrobeMerc(
	item: WardrobeItemDto,
	cls: TfClass,
	team: "red" | "blu"
): MercSpec | null {
	const act = wardrobeAct(item.id, cls);
	return act ? { act, cls, team } : null;
}

/**
 * How the figure moves when left alone. It opens facing the viewer and sways
 * a little; a drag turns it and it eases back. A taunt plays its clip without
 * turning.
 */
export const wardrobeTurn = (item: WardrobeItemDto): "sway" | "none" =>
	item.kind === "taunt" ? "none" : "sway";

/** The worn look for an effect, or null when an item is none: `wardrobeMerc`
 * draws it. */
export function wardrobeModels(
	item: WardrobeItemDto,
	tfClass: TfClass,
	team: "red" | "blu"
): WornModels | null {
	const effect = WARDROBE_EFFECTS[item.id];
	return effect === undefined ? null : sampleLook(tfClass, team, true, effect);
}

// The figure that shows a Wardrobe item, on any of the nine classes: what he
// does (packages/tf-stage's clip library) or what circles his head, from the
// same tables as the player's own figure (./wardrobe-acts.ts).

import type { WardrobeItem } from "@hype/contracts/wardrobe-catalog";
import type { MercSpec } from "@hype/tf-stage";
import type { TfClass } from "@/lib/class-avatar";

import { wardrobeAct, wardrobeEffect } from "./wardrobe-acts";

/** The merc in an item's animation, empty-handed, or standing proud under its
 * effect; null for an item that has neither. */
export function wardrobeMerc(
	item: Pick<WardrobeItem, "id">,
	cls: TfClass,
	team: "red" | "blu"
): MercSpec | null {
	const act = wardrobeAct(item.id, cls);
	if (act) {
		return { act, cls, team };
	}
	const unusual = wardrobeEffect(item.id);
	return unusual ? { cls, pose: "proud", team, unusual } : null;
}

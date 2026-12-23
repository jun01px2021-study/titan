// Which TF2 animation or effect a Wardrobe item puts on a figure: the item's
// own preview (./wardrobe-models.ts) and the player's figure that wears it
// (components/worn-look/worn-spec.ts) read the same tables.

import type { WardrobeLoadout } from "@hype/contracts/wardrobe-catalog";
import type { MercSpec } from "@hype/tf-stage";

/**
 * TF2's animations on every class, by their name in the clip library. A
 * stance is one held moment, or a loop that stays in place (the crouch, the
 * raised hand); a taunt plays. At Ease holds the losing team's idle at 0.1:
 * a Soldier's hands hang at the hips until 0.18, then one comes up.
 */
export const WARDROBE_ACTS: Record<string, NonNullable<MercSpec["act"]>> = {
	"stance-1": { clip: "loser", hold: 0.1 },
	"stance-2": { clip: "crouch_melee" },
	"stance-3": { clip: "conga", hold: 0.6 },
	"stance-4": { clip: "kazotsky_kick", hold: 0.3 },
	"stance-7": { clip: "mannrobics", hold: 0.4 },
	"stance-8": { clip: "high_five_wait" },
	"taunt-kazotsky": { clip: "kazotsky_kick" },
};

/** The particle effect of an unusual item. */
export const WARDROBE_EFFECTS: Record<string, number> = {
	"unusual-blizzardy-storm": 30,
	"unusual-burning-flames": 13,
	"unusual-circling-heart": 19,
};

/**
 * Whether an item shows on every class, so a player's figure can wear it. The
 * rest have a clip on the posing Soldier alone (./wardrobe-models.ts).
 */
export const wardrobeFitsEveryClass = ({ id }: { id: string }): boolean =>
	id in WARDROBE_EFFECTS || id in WARDROBE_ACTS;

/** What a figure does and what burns over it in these items. */
export function wardrobeWorn(
	worn: WardrobeLoadout | undefined
): Pick<MercSpec, "act" | "unusual"> {
	const [act] = [worn?.stance, worn?.taunt, worn?.avatar].flatMap(
		(id) => (id && WARDROBE_ACTS[id]) || []
	);
	const unusual = worn?.unusual ? WARDROBE_EFFECTS[worn.unusual] : undefined;
	return {
		...(act ? { act } : {}),
		...(unusual === undefined ? {} : { unusual }),
	};
}

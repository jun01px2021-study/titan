// Which TF2 animation or effect a Wardrobe item puts on a figure: the item's
// own preview (./wardrobe-models.ts) and the player's figure that wears it
// (components/worn-look/worn-spec.ts) read the same tables.

import type { WardrobeLoadout } from "@hype/contracts/wardrobe-catalog";
import type { MercSpec } from "@hype/tf-stage";

type Act = NonNullable<MercSpec["act"]>;

/**
 * TF2's animations on every class, by their name in the clip library. A
 * stance is one held moment, or a loop that stays in place (the crouch, the
 * raised hand); a taunt and an animated avatar play. At Ease holds the losing
 * team's idle at 0.1: a Soldier's hands hang at the hips until 0.18, then one
 * comes up. Applause holds the clap where all nine have their hands together.
 * Open Arms holds the hug before the run at 0.11, arms out; three classes
 * open theirs at another moment (`holds`).
 */
const WARDROBE_ACTS: Record<
	string,
	Act & { holds?: Partial<Record<MercSpec["cls"], number>> }
> = {
	"avatar-laugh": { clip: "schadenfreude" },
	"stance-1": { clip: "loser", hold: 0.1 },
	"stance-2": { clip: "crouch_melee" },
	"stance-3": { clip: "conga", hold: 0.6 },
	"stance-4": { clip: "kazotsky_kick", hold: 0.3 },
	"stance-5": { clip: "commending_clap", hold: 0.55 },
	"stance-6": {
		clip: "bear_hug",
		hold: 0.11,
		holds: { heavy: 0.82, sniper: 0.88, spy: 0.55 },
	},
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

/** What a class does in an item; undefined for one that is an effect. */
export function wardrobeAct(id: string, cls: MercSpec["cls"]): Act | undefined {
	const entry = WARDROBE_ACTS[id];
	if (!entry) {
		return;
	}
	const { holds, ...act } = entry;
	const hold = holds?.[cls];
	return hold === undefined ? act : { ...act, hold };
}

/** What a figure of this class does and what burns over it in these items. */
export function wardrobeWorn(
	worn: WardrobeLoadout | undefined,
	cls: MercSpec["cls"]
): Pick<MercSpec, "act" | "unusual"> {
	const [act] = [worn?.stance, worn?.taunt, worn?.avatar].flatMap(
		(id) => (id && wardrobeAct(id, cls)) || []
	);
	const unusual = worn?.unusual ? WARDROBE_EFFECTS[worn.unusual] : undefined;
	return {
		...(act ? { act } : {}),
		...(unusual === undefined ? {} : { unusual }),
	};
}

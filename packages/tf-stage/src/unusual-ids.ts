// The unusual effects the stage can draw, by our id and by TF2's.

export const UNUSUAL_EFFECT_IDS = [
	"burning-flames",
	"scorching-flames",
	"circling-tf-logo",
	"sunbeams",
	"green-energy",
	"purple-energy",
	"circling-heart",
	"open-jar",
	"falling-paperwork",
	"foul-balls",
	"pumpkin-committee",
	"blizzardy-storm",
	"contested-points",
	"arrow-practice",
	"ghost-conga",
	"hats-on-hats",
	"circling-sandvich",
	"circling-doves",
	"sticky-halo",
	"rocket-crossfire",
	"pocket-sentry",
	"bread-teleport",
	"tiny-abduction",
	"payload-lap",
	"unboxing-loop",
] as const;

export type UnusualEffectId = (typeof UNUSUAL_EFFECT_IDS)[number];

/** TF2's own particle ids (as Steam and the item schema give them) for the
 * effects drawn here. effects.json in the assets names every id. */
export const UNUSUAL_BY_TF_ID: Readonly<Record<number, UnusualEffectId>> = {
	9: "green-energy",
	10: "purple-energy",
	11: "circling-tf-logo",
	13: "burning-flames",
	14: "scorching-flames",
	17: "sunbeams",
	19: "circling-heart",
	30: "blizzardy-storm",
};

/** An effect by our id or TF2's particle id; undefined when not drawn here. */
export function unusualId(
	effect: UnusualEffectId | number | undefined
): UnusualEffectId | undefined {
	if (typeof effect === "number") {
		return UNUSUAL_BY_TF_ID[effect];
	}
	return effect;
}

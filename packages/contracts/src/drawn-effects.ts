// The Unusual effects of the Wardrobe that are our own drawings (#1837): TF2
// has none like them, so they have no effect number (wardrobe-tf2.ts).

/** By the name in the item id, "unusual-<name>", and in tf-stage's effects. */
export const DRAWN_EFFECTS = [
	"arrow-practice",
	"bread-teleport",
	"circling-doves",
	"circling-sandvich",
	"contested-points",
	"falling-paperwork",
	"foul-balls",
	"ghost-conga",
	"hats-on-hats",
	"open-jar",
	"payload-lap",
	"pocket-sentry",
	"pumpkin-committee",
	"rocket-crossfire",
	"sticky-halo",
	"tiny-abduction",
	"unboxing-loop",
] as const;

export type DrawnEffect = (typeof DRAWN_EFFECTS)[number];

/** The drawn effect a worn Unusual item shows; undefined for any other id. */
export const drawnEffect = (id: string): DrawnEffect | undefined =>
	DRAWN_EFFECTS.find((name) => id === `unusual-${name}`);

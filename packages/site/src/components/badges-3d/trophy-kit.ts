/*
 * The guild trophies (titan#1689): which there are and what each is made of.
 * Their models are built in code (trophy-models.ts) and drawn by the medals'
 * own stage (badge-stage.ts), so they share its metals, light and viewer.
 * Stills of the same models, for lists and where 3D is off, are in
 * apps/web/public/trophies-3d/v1. Pure data: no three.js here.
 */

export const TROPHY_KINDS = [
	"week-1",
	"week-2",
	"week-3",
	"rival-cup",
	"gold-contract",
	"season",
] as const;
export type TrophyModel = (typeof TROPHY_KINDS)[number];

const PREFIX = "trophy:";

/** The badge key of a trophy's model. */
export const trophyKey = (kind: TrophyModel) => `${PREFIX}${kind}`;

/** The trophy a key names, or null. */
export function trophyOf(key: string): TrophyModel | null {
	const kind = key.startsWith(PREFIX) ? key.slice(PREFIX.length) : "";
	return TROPHY_KINDS.find((k) => k === kind) ?? null;
}

/** The still picture of a trophy's model, TROPHY_STILL.w x h. */
export const trophyStill = (kind: TrophyModel) =>
	`/trophies-3d/v1/${kind}.webp`;
export const TROPHY_STILL = { h: 560, w: 480 };

/** The parts in the guild's colour where no guild is meant: the stills. */
export const TROPHY_COLOR = "oklch(0.55 0.17 255)";

/** What is engraved on a trophy: the winner and the week it was won. */
export interface TrophyPlaque {
	/** The guild's emblem as a picture, drawn in the engraving's ink. */
	emblem?: CanvasImageSource | null;
	/** The guild's name. */
	name: string;
	/** "Week 47 · 2026". */
	when: string;
}

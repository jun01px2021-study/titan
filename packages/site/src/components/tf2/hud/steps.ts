// The builder's steps, in the order the page shows them; the waiting fills
// lay out the same steps. The last one is the page's own: what happens to the
// finished HUD (a download on titan.tf, an install in the launcher).

export const BUILDER_STEPS = ["Start", "Elements", "Look"] as const;

export type BuilderStep = (typeof BUILDER_STEPS)[number];

/** The board and the steps next to each other, at any width (the launcher's window). */
export const BUILDER_COLUMNS = "grid-cols-[minmax(0,7fr)_minmax(0,5fr)]";

/** The last step's number on the page. */
export const LAST_STEP = BUILDER_STEPS.length + 1;

/** A step's number on the page, from 1. */
export function stepNumber(step: BuilderStep): number {
	return BUILDER_STEPS.indexOf(step) + 1;
}

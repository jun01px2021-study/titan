// Which war paints and weapon skins the stage can draw. On its own, so a page
// that only asks does not load the code that lays one (paint-plan.ts).

/** The newest paint whose files are made (tools/tf-assets/paints.py). A paint
 * TF2 adds later stays out of 3D until the converter has run on it. */
const NEWEST_PAINT = 442;

/** Whether the stage can draw a paint, by its paint kit's number. */
export const hasPaint = (kit: number): boolean => kit <= NEWEST_PAINT;

/** The paint on a weapon: the paint kit's number, the weapon's definition
 * index and the wear, 1 (Factory New) to 5. */
export interface PaintPick {
	kit: number;
	weapon: number;
	wear: number;
}

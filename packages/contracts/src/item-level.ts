// The levels of an item (TF2 style): a definition's range and the words of a
// copy's level. ./item-schema has them too; a page that only needs the words
// reads this small file.

/** TF2 item levels run 1 to 100; the same bounds apply here. */
export const ITEM_LEVEL_MIN = 1;
export const ITEM_LEVEL_MAX = 100;

export interface ItemLevelRange {
	max: number;
	min: number;
}

const clampLevel = (n: number) =>
	Math.min(ITEM_LEVEL_MAX, Math.max(ITEM_LEVEL_MIN, Math.trunc(n)));

const positive = (n: unknown): number | null =>
	typeof n === "number" && Number.isFinite(n) && n >= ITEM_LEVEL_MIN ? n : null;

/**
 * The level range of an item definition (legacy item_minlevel and
 * item_maxlevel). 0 or missing on both ends means the item has no level; one
 * end set means a fixed level; a reversed range is put in order.
 */
export function itemLevelRange(def: {
	maxLevel?: number | null;
	minLevel?: number | null;
}): ItemLevelRange | null {
	const lo = positive(def.minLevel);
	const hi = positive(def.maxLevel);
	if (lo === null && hi === null) {
		return null;
	}
	const a = clampLevel(lo ?? hi ?? ITEM_LEVEL_MIN);
	const b = clampLevel(hi ?? lo ?? ITEM_LEVEL_MIN);
	return { max: Math.max(a, b), min: Math.min(a, b) };
}

/** "Level 42 Trail" (TF2 style). Null level: just the type. */
export function itemLevelLabel(
	level: number | null | undefined,
	type: string
): string {
	return typeof level === "number" && level >= ITEM_LEVEL_MIN
		? `Level ${level} ${type}`.trim()
		: type;
}

/** "Level 1-100" or "Level 5" for a definition's range (null: no level). */
export function itemLevelRangeLabel(
	range: ItemLevelRange | null
): string | null {
	if (!range) {
		return null;
	}
	return range.min === range.max
		? `Level ${range.min}`
		: `Level ${range.min}-${range.max}`;
}

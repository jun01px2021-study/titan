// Numbers of a mission are text ("" leaves the key out, see ./mission). These
// turn that text into a place on a slider or a step, and back.

export interface NumberRange {
	max?: number;
	min?: number;
	step?: number;
}

/** Decimals kept: enough for a multiplier, short enough for a .pop file. */
const PLACES = 3;

/** The number a text holds, or null for blank and anything else. */
export function numberOf(text: string): number | null {
	const value = text.trim() === "" ? Number.NaN : Number(text);
	return Number.isFinite(value) ? value : null;
}

/** A number as a .pop file writes it: no float dust, no trailing zeros. */
export const numberText = (value: number): string =>
	String(Number(value.toFixed(PLACES)));

/** Inside the range. */
export const clamp = (value: number, { max, min }: NumberRange): number =>
	Math.min(
		max ?? Number.POSITIVE_INFINITY,
		Math.max(min ?? Number.NEGATIVE_INFINITY, value)
	);

/**
 * The text one step up or down. A blank field steps from `start`, what the
 * game does without the key; one press on it lands beside that number.
 */
export function stepText(
	text: string,
	direction: -1 | 1,
	range: NumberRange,
	start = 0
): string {
	const from = numberOf(text) ?? start;
	return numberText(clamp(from + direction * (range.step ?? 1), range));
}

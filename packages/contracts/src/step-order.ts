/**
 * The order of the steps of a challenge pack, shared by the server (the
 * contracts hub) and the site (/challenges). Staff number steps in their
 * names: "Wave 2", "Act IV", "Death Seeker IX". Names sort naturally with
 * Roman numerals read as numbers, so "Act IX" comes after "Act V" and
 * "Wave 10" after "Wave 2".
 */

const ROMAN = /\b[IVX]{1,6}\b/g;
const NUMBER = /\d+/g;
const ROMAN_VALUE: Record<string, number> = { I: 1, V: 5, X: 10 };
const ROMAN_NUMERAL = /^X{0,3}(IX|IV|V?I{0,3})$/;

/** The value of a Roman numeral (I to XXXIX), or null when it is not one. */
export function romanValue(text: string): number | null {
	if (!ROMAN_NUMERAL.test(text) || text === "") {
		return null;
	}
	let total = 0;
	for (let i = 0; i < text.length; i += 1) {
		const value = ROMAN_VALUE[text.charAt(i)] ?? 0;
		const next = ROMAN_VALUE[text.charAt(i + 1)] ?? 0;
		total += value < next ? -value : value;
	}
	return total;
}

/** The name with each Roman numeral written as a number. */
function withNumbers(name: string): string {
	return name.replace(ROMAN, (token) => {
		const value = romanValue(token);
		return value === null ? token : String(value);
	});
}

const natural = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** Compare two step names in reading order ("Act V" before "Act IX"). */
export function compareStepNames(a: string, b: string): number {
	return natural.compare(withNumbers(a), withNumbers(b));
}

/**
 * Whether the steps read as a sequence: every name carries a number and the
 * numbers differ from step to step ("Wave 1" to "Wave 6", "Act I" to "Act
 * IV"). Otherwise the steps are a set to finish in any order, and the page
 * must not draw them as a false sequence ("Defeat Bosses in 50 Floor" and
 * "Find Items in 50 Floor" share their number).
 */
export function readsInOrder(names: readonly string[]): boolean {
	if (names.length < 2) {
		return false;
	}
	const keys = names.map((name) => withNumbers(name).match(NUMBER)?.join(","));
	if (keys.some((key) => key === undefined)) {
		return false;
	}
	return new Set(keys).size === keys.length;
}

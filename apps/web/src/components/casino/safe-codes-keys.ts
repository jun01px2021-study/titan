/** The codes are shown a thousand at a time, by their first digit. */
export const CODES_IN_BLOCK = 1000;

interface Codes {
	/** The first code on show. */
	first: number;
	taken: ReadonlySet<number>;
}

/** The nearest code from `code` on that can be picked, `step` at a time. */
function freeFrom(
	{ first, taken }: Codes,
	code: number,
	step: number
): number | null {
	let at = code;
	while (at >= first && at < first + CODES_IN_BLOCK) {
		if (!taken.has(at)) {
			return at;
		}
		at += step;
	}
	return null;
}

/**
 * The one code the Tab key stops at: where the arrow keys were, else the code
 * on the wheels, else the first that is left. Null when none is left.
 */
export function tabStop({
	at,
	chosen,
	...codes
}: Codes & { at: number | null; chosen: number | null }): number | null {
	const last = codes.first + CODES_IN_BLOCK;
	const here = [at, chosen].find(
		(code) =>
			code !== null &&
			code >= codes.first &&
			code < last &&
			!codes.taken.has(code)
	);
	return here ?? freeFrom(codes, codes.first, 1);
}

/** The code a key goes to from `from`, or null: another key, or the edge. */
export function codeAfterKey({
	columns,
	from,
	key,
	...codes
}: Codes & { columns: number; from: number; key: string }): number | null {
	switch (key) {
		case "ArrowRight":
			return freeFrom(codes, from + 1, 1);
		case "ArrowLeft":
			return freeFrom(codes, from - 1, -1);
		case "ArrowDown":
			return freeFrom(codes, from + columns, columns);
		case "ArrowUp":
			return freeFrom(codes, from - columns, -columns);
		case "Home":
			return freeFrom(codes, codes.first, 1);
		case "End":
			return freeFrom(codes, codes.first + CODES_IN_BLOCK - 1, -1);
		default:
			return null;
	}
}

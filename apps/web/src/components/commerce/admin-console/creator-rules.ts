// Pure input rules of the creator code forms (unit-tested in creator-rules.test.ts).
import {
	CREATOR_CODE_MAX_LENGTH,
	CREATOR_CODE_MAX_MONTH_CENTS,
	CREATOR_CODE_MAX_PERCENT,
	CREATOR_CODE_MIN_LENGTH,
	CREATOR_CODE_RE,
} from "@hype/contracts/creator-code-limits";

import { parseCents, parseWhole } from "./staff-fields";

export interface CreatorNumbersInput {
	/** Dollars, as typed. */
	month: string;
	percent: string;
}

export interface CreatorNumbers {
	monthMaxCents: number;
	percent: number;
}

/** What the typed percent and month limit mean, or why they do not work. */
export function creatorNumbers(
	input: CreatorNumbersInput
): { invalid: string } | { numbers: CreatorNumbers } {
	const percent = parseWhole(input.percent);
	if (!percent || percent > CREATOR_CODE_MAX_PERCENT) {
		return {
			invalid: `Enter a percent from 1 to ${CREATOR_CODE_MAX_PERCENT}.`,
		};
	}
	const monthMaxCents = parseCents(input.month);
	if (!monthMaxCents || monthMaxCents > CREATOR_CODE_MAX_MONTH_CENTS) {
		return {
			invalid: `Enter a month limit up to $${(CREATOR_CODE_MAX_MONTH_CENTS / 100).toLocaleString("en-US")}.`,
		};
	}
	return { numbers: { monthMaxCents, percent } };
}

/** Why a code cannot be used, or null. */
export const creatorCodeProblem = (code: string): string | null =>
	CREATOR_CODE_RE.test(code.trim())
		? null
		: `Use ${CREATOR_CODE_MIN_LENGTH} to ${CREATOR_CODE_MAX_LENGTH} letters, digits, dashes or underscores for the code.`;

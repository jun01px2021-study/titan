// A change of a balance list while somebody still types it (#1870). Pure.
import { attributeProblem } from "@hype/contracts/balance/limits";
import { tidyText } from "@hype/contracts/balance/line-text";
import {
	type BalanceAttribute,
	type BalanceListId,
	isTextList,
	LINE_TEXT,
	lineText,
} from "@hype/contracts/balance/lists";

type Rows = readonly BalanceAttribute[];

const isNamed = (name: string) => (row: BalanceAttribute) =>
	row.name.toLowerCase() === name.toLowerCase();

/** The live value of an attribute; undefined when the weapon has none. */
export const liveRow = (
	live: Rows,
	name: string
): BalanceAttribute | undefined => live.find(isNamed(name));

/** What the weapon has now and the draft has not. */
export const takenOut = (rows: Rows, live: Rows): BalanceAttribute[] =>
	live.filter(({ name }) => !rows.some(isNamed(name)));

/** The draft as it is sent: a subtitle without the spaces nobody sees. */
export const tidyDraft = (
	list: BalanceListId,
	rows: Rows
): BalanceAttribute[] =>
	isTextList(list)
		? [{ name: LINE_TEXT, value: tidyText(lineText(rows)) }]
		: [...rows];

/**
 * The draft for the picture of it. A box that is empty or out of its range for
 * a moment shows the live value, and a new one without a value is left out.
 */
export function draftPreview(
	list: BalanceListId,
	rows: Rows,
	live: Rows
): BalanceAttribute[] {
	if (isTextList(list)) {
		const tidy = tidyDraft(list, rows);
		return lineText(tidy) === "" ? [...live] : tidy;
	}
	return rows.flatMap((row) =>
		attributeProblem(list, row, live) === null
			? [row]
			: (liveRow(live, row.name) ?? [])
	);
}

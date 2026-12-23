// The in-game news entry about a new version of a balance list (#1706). Pure.
import { attributeDiffs, isChanged } from "@hype/contracts/balance/changes";
import {
	BALANCE_LISTS,
	type BalanceDiff,
	type BalanceListId,
} from "@hype/contracts/balance/lists";

const TITLE_NAMES = 3;
const BODY_MAX = 256;

/** "Bat, Kukri and 4 more" */
export function weaponNames(names: readonly string[]): string {
	const more = names.length - TITLE_NAMES;
	const shown = names.slice(0, TITLE_NAMES).join(", ");
	return more > 0 ? `${shown} and ${more} more` : shown;
}

/** "Bat: damage bonus 11 to 8, bleeding duration removed" */
export function diffLine({ after, before, name }: BalanceDiff): string {
	const parts = attributeDiffs(before, after)
		.filter(isChanged)
		.map((row) => {
			if (row.after === null) {
				return `${row.name} removed`;
			}
			return row.before === null
				? `${row.name} ${row.after} added`
				: `${row.name} ${row.before} to ${row.after}`;
		});
	return `${name}: ${parts.join(", ")}`;
}

/** As many whole lines as the news menu shows. */
export function balanceNews(
	list: BalanceListId,
	diffs: readonly BalanceDiff[]
): { body: string; title: string } {
	const names = weaponNames(diffs.map(({ name }) => name));
	let body = "";
	for (const diff of diffs) {
		const next = `${body}${body ? "\n" : ""}${diffLine(diff)}`;
		if (next.length > BODY_MAX) {
			break;
		}
		body = next;
	}
	return {
		body,
		title: `${BALANCE_LISTS[list].label} weapon changes: ${names}`.slice(
			0,
			BODY_MAX
		),
	};
}

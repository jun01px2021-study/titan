// The in-game news entry about a new version of a balance list (#1706). Pure.
import {
	attributeDiffs,
	diffText,
	isChanged,
} from "@hype/contracts/balance/changes";
import {
	BALANCE_LISTS,
	type BalanceDiff,
	type BalanceListId,
	isBanList,
	isTextList,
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
	const parts = attributeDiffs(before, after).filter(isChanged).map(diffText);
	return `${name}: ${parts.join(", ")}`;
}

function whatChanged(list: BalanceListId): string {
	if (isTextList(list)) {
		return "subtitle changes";
	}
	return isBanList(list) ? "weapon bans changed" : "weapon changes";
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
			// A long subtitle on its own still says how it starts.
			body ||= next.slice(0, BODY_MAX);
			break;
		}
		body = next;
	}
	return {
		body,
		title: `${BALANCE_LISTS[list].label} ${whatChanged(list)}: ${names}`.slice(
			0,
			BODY_MAX
		),
	};
}

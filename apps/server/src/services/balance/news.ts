// The update about a new version of a balance list (#1706). Pure.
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
import { UPDATE_SUMMARY_MAX } from "@hype/contracts/updates-limits";

import { escapeMarkdown } from "../updates/bbcode/markdown";

const TITLE_NAMES = 3;
const TITLE_MAX = 256;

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

const QUIET = /[\p{P}\s]+/gu;

/** The words of a line, without capitals and punctuation. */
const wordsOf = (attributes: BalanceDiff["after"]): string =>
	attributes
		.map(({ value }) => value.toLowerCase().replaceAll(QUIET, ""))
		.join("|");

/** What players hear about: not a subtitle with only a new comma or capital. */
export const worthTelling = (
	list: BalanceListId,
	diffs: readonly BalanceDiff[]
): BalanceDiff[] =>
	diffs.filter(
		({ after, before }) =>
			!isTextList(list) || wordsOf(after) !== wordsOf(before)
	);

function whatChanged(list: BalanceListId): string {
	if (isTextList(list)) {
		return "subtitle changes";
	}
	return isBanList(list) ? "weapon bans changed" : "weapon changes";
}

/** All changes as a list, and as many whole ones as the summary has room for. */
export function balanceNews(
	list: BalanceListId,
	diffs: readonly BalanceDiff[]
): { body: string; summary: string; title: string } {
	const names = weaponNames(diffs.map(({ name }) => name));
	const lines = diffs.map(diffLine);
	let summary = "";
	for (const line of lines) {
		const next = summary ? `${summary}. ${line}` : line;
		if (next.length > UPDATE_SUMMARY_MAX) {
			// A long subtitle on its own still says how it starts.
			summary ||= next.slice(0, UPDATE_SUMMARY_MAX);
			break;
		}
		summary = next;
	}
	return {
		body: lines.map((line) => `- ${escapeMarkdown(line)}`).join("\n"),
		summary,
		title: `${BALANCE_LISTS[list].label} ${whatChanged(list)}: ${names}`.slice(
			0,
			TITLE_MAX
		),
	};
}

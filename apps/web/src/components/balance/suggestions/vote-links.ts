// The addresses and the title of the balance votes (#1706). The first list is
// the one an address without `list` is about.
import {
	BALANCE_LIST_IDS,
	type BalanceListId,
	isBalanceList,
	isTextList,
} from "@hype/contracts/balance/lists";
import type { Route } from "next";

const [FIRST_LIST] = BALANCE_LIST_IDS;

export const balanceListParam = (
	raw: string | string[] | undefined
): BalanceListId => (isBalanceList(raw) ? raw : FIRST_LIST);

/** The list as a param; nothing for the first one. */
export const listParams = (list: BalanceListId): { list?: BalanceListId } =>
	list === FIRST_LIST ? {} : { list };

function withParams(path: string, list: BalanceListId, weapon?: string) {
	const query = new URLSearchParams({
		...listParams(list),
		...(weapon ? { weapon } : {}),
	}).toString();
	return (query ? `${path}?${query}` : path) as Route;
}

/** What the page with the votes of a list is called. */
export const votesTitle = (list: BalanceListId) =>
	isTextList(list) ? "Subtitle votes" : "Weapon balance votes";

export const votesHref = (list: BalanceListId, weapon?: string) =>
	withParams("/workshop/balance", list, weapon);
export const suggestHref = (list: BalanceListId, weapon?: string) =>
	withParams("/workshop/balance/new", list, weapon);

/** The votes with the subtitles of this episode below them. */
export const episodeHref = (list: BalanceListId, episode: string): Route =>
	`${votesHref(list)}&episode=${episode}` as Route;

/**
 * The open votes about a weapon: the vote itself when there is one, else the
 * list. A plain function: a choice between two typed links in one expression
 * is too much for TypeScript (TS2590).
 */
export function openVotesHref(
	list: BalanceListId,
	weapon: string,
	open: readonly string[]
): Route {
	if (open.length === 1) {
		return `/workshop/balance/${open[0]}` as Route;
	}
	return votesHref(list, weapon);
}

/** Everything about one weapon: its stats now and its votes (#1870). */
export const weaponHref = (list: BalanceListId, weapon: string): Route =>
	`/workshop/balance/weapon/${list}/${weapon}` as Route;

/** Where a card opens: a subtitle has no page, so its vote or a new one. */
export function overviewHref(
	list: BalanceListId,
	id: string,
	open: readonly string[]
): Route {
	if (!isTextList(list)) {
		return weaponHref(list, id);
	}
	if (open.length > 0) {
		return openVotesHref(list, id, open);
	}
	return suggestHref(list, id);
}

/** The votes about a weapon that are over. */
export const decidedHref = (list: BalanceListId, weapon: string): Route =>
	`${votesHref(list, weapon)}&view=decided` as Route;

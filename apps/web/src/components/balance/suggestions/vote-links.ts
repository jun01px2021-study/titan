// The addresses of the weapon votes (#1706). The first list is the one an
// address without `list` is about.
import {
	BALANCE_LIST_IDS,
	type BalanceListId,
	isBalanceList,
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

export const votesHref = (list: BalanceListId, weapon?: string) =>
	withParams("/workshop/balance", list, weapon);
export const suggestHref = (list: BalanceListId, weapon?: string) =>
	withParams("/workshop/balance/new", list, weapon);

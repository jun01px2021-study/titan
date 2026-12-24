import type { BalanceListId } from "@hype/contracts/balance/lists";
import type { Route } from "next";

/** Opens the list whose votes wait for staff. */
export const WAITING_VOTES_HREF = "/admin/servers/balance/suggestions" as Route;

export const balanceHref = (list: BalanceListId) =>
	`/admin/servers/balance/${list}` as Route;
export const balanceHistoryHref = (list: BalanceListId) =>
	`/admin/servers/balance/${list}/history` as Route;
/** How MvM runs went on each version. */
export const balanceRunsHref = (list: BalanceListId) =>
	`/admin/servers/balance/${list}/runs` as Route;
export const balanceSuggestionsHref = (list: BalanceListId) =>
	`/admin/servers/balance/${list}/suggestions` as Route;

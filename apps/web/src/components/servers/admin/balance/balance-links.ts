import type { BalanceListId } from "@hype/contracts/balance/lists";
import type { Route } from "next";

export const balanceHref = (list: BalanceListId) =>
	`/admin/servers/balance/${list}` as Route;
export const balanceHistoryHref = (list: BalanceListId) =>
	`/admin/servers/balance/${list}/history` as Route;
export const balanceSuggestionsHref = (list: BalanceListId) =>
	`/admin/servers/balance/${list}/suggestions` as Route;

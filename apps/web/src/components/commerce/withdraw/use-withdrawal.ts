"use client";

// One withdrawal in the making (#524): the picks over the live stock, their
// total, and what still stops the order.

import type {
	WithdrawItem,
	WithdrawStock,
} from "@hype/contracts/item-withdrawals";
import type { WithdrawalRequirementsResponse } from "@hype/contracts/withdrawal-requirements";

import { dailyRoom } from "../exchange/withdraw-requirements";
import type { ExchangeOverview } from "../types";
import {
	addOne,
	linesTotal,
	pickCount,
	pickLines,
	removeOne,
	setCount,
	tapItem,
	trimPicks,
	withdrawBlock,
} from "./model";
import type { CountActions } from "./picks-panel";
import { usePicks, useWithdrawStock } from "./use-withdraw-items";

const LOADING_STOCK: WithdrawStock = {
	delivery: "open",
	items: [],
	maxRefined: 0,
	readable: true,
};

export function useWithdrawal(
	data: ExchangeOverview,
	requirements: WithdrawalRequirementsResponse | undefined
) {
	const query = useWithdrawStock();
	const [picks, setPicks] = usePicks();
	const stock = query.data ?? LOADING_STOCK;
	const lines = pickLines(picks, stock.items);
	const total = linesTotal(lines);
	const block = withdrawBlock({
		dailyRoom: requirements ? dailyRoom(requirements) : null,
		gems: data.wallets.gemsWithdrawable,
		hasTradeUrl: data.hasTradeUrl,
		picks,
		requirements: requirements?.requirements ?? null,
		stock,
	});
	const actions: CountActions = {
		onAdd: (item) => setPicks(addOne(picks, item)),
		onCount: (item, count) => setPicks(setCount(picks, item, count)),
		onRemove: (key) => setPicks(removeOne(picks, key)),
	};
	return {
		actions,
		block,
		count: pickCount(picks),
		lines,
		picks,
		query,
		/** The stock is in: an order can be judged. */
		ready: Boolean(query.data),
		setPicks,
		stock,
		tap: (item: WithdrawItem) => setPicks(tapItem(picks, item)),
		total,
		trim: () => setPicks(trimPicks(picks, stock.items)),
	};
}

export type Withdrawal = ReturnType<typeof useWithdrawal>;

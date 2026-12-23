"use client";

// Pick TF2 items for gems (#524): the shared item picker over what Titan Bot
// has free, and the picks beside it. On a phone the picks are a bottom
// drawer behind a bar that stays in reach.

import {
	MAX_WITHDRAW_ITEMS,
	type WithdrawItem,
	type WithdrawStock,
} from "@hype/contracts/item-withdrawals";
import type { WithdrawalRequirementsResponse } from "@hype/contracts/withdrawal-requirements";
import { BottomSheet } from "@hype/ui/components/bottom-sheet";
import { Button } from "@hype/ui/components/button";
import { SheetBody, SheetFooter } from "@hype/ui/components/sheet-parts";
import { useMemo, useState } from "react";

import { ConfirmDialog } from "@/components/core/confirm-button";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { ItemPicker } from "@/components/items/picker/item-picker";
import { countLabel, formatNumberFull } from "@/lib/format";

import { dailyRoom } from "../exchange/withdraw-requirements";
import type { ExchangeOverview } from "../types";
import {
	addOne,
	deliveryBlock,
	dropItem,
	linesTotal,
	pickCount,
	pickLines,
	removeOne,
	shownItemOrders,
	trimPicks,
	withdrawBlock,
	withdrawPickerItem,
} from "./model";
import { ItemOrderCard } from "./order-status";
import { BlockNotice, ExactGems, PickList, PickSummary } from "./picks-panel";
import {
	useItemOrders,
	usePicks,
	useWithdrawItems,
	useWithdrawStock,
} from "./use-withdraw-items";

const LOADING_STOCK: WithdrawStock = {
	delivery: "open",
	items: [],
	maxRefined: 0,
	readable: true,
};

function useWithdrawal(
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
		gems: data.wallets.gems,
		hasTradeUrl: data.hasTradeUrl,
		picks,
		requirements: requirements?.requirements ?? null,
		stock,
	});
	return {
		add: (item: WithdrawItem) => setPicks(addOne(picks, item)),
		block,
		count: pickCount(picks),
		lines,
		picks,
		query,
		/** The stock is in: an order can be judged. */
		ready: Boolean(query.data),
		remove: (key: string) => setPicks(removeOne(picks, key)),
		setPicks,
		stock,
		toggle: (item: WithdrawItem) =>
			setPicks(
				picks[item.key] ? dropItem(picks, item.key) : addOne(picks, item)
			),
		total,
		trim: () => setPicks(trimPicks(picks, stock.items)),
	};
}

type Withdrawal = ReturnType<typeof useWithdrawal>;

/** The order button, or the reason it is closed. */
function OrderAction({
	busy,
	onMetal,
	onOrder,
	withdrawal: { block, count, ready, total, trim },
}: {
	busy: boolean;
	onMetal: () => void;
	onOrder: () => void;
	withdrawal: Withdrawal;
}) {
	if (block && ready) {
		return <BlockNotice block={block} onMetal={onMetal} onTrim={trim} />;
	}
	if (count === 0) {
		return null;
	}
	return (
		<Button
			busy={busy}
			className="h-11 w-full text-base"
			disabled={!ready}
			onClick={onOrder}
			size="lg"
		>
			Withdraw for
			<ExactGems className="font-bold" value={total} />
		</Button>
	);
}

/** Last look before the gems leave: the items, the price, what is left. */
function ConfirmOrder({
	gems,
	onConfirm,
	onOpenChange,
	open,
	withdrawal: { count, lines, total },
}: {
	gems: number;
	onConfirm: () => void;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	withdrawal: Withdrawal;
}) {
	return (
		<ConfirmDialog
			body={
				<div className="space-y-3 text-sm">
					<ul className="max-h-40 space-y-1 overflow-y-auto overscroll-contain rounded-xl bg-tint p-3">
						{lines.map((line) => (
							<li
								className="flex items-baseline justify-between gap-3"
								key={line.item.key}
							>
								<span className="min-w-0">
									{line.count}x {line.item.name}
								</span>
								<ExactGems value={line.gems} />
							</li>
						))}
					</ul>
					<PickSummary gems={gems} total={total} />
				</div>
			}
			confirmLabel="Place order"
			description="The gems leave your balance now and the items are held for you. Staff check the order, then Titan Bot sends the items to your Steam trade URL. If they can't be handed over, your gems come back."
			onConfirm={onConfirm}
			onOpenChange={onOpenChange}
			open={open}
			title={`Withdraw ${countLabel(count, "item")} for ${formatNumberFull(total)} gems?`}
		/>
	);
}

/** The way to the picks on a phone, always in reach. */
function PicksBar({
	onOpen,
	open,
	withdrawal: { block, count, total },
}: {
	onOpen: () => void;
	open: boolean;
	withdrawal: Withdrawal;
}) {
	if (count === 0) {
		return null;
	}
	return (
		<div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 md:bottom-4 lg:hidden">
			<div className="flex items-center gap-3 rounded-2xl bg-card p-2.5 pl-4 shadow-lg">
				<div className="min-w-0 flex-1 leading-tight">
					<p className="font-semibold text-sm">{countLabel(count, "item")}</p>
					<ExactGems className="text-muted-foreground text-sm" value={total} />
				</div>
				<Button
					aria-expanded={open}
					className="h-10 px-4"
					onClick={onOpen}
					size="lg"
				>
					{block ? "View items" : "Review"}
				</Button>
			</div>
		</div>
	);
}

export function WithdrawItems({
	data,
	onMetal,
	requirements,
}: {
	data: ExchangeOverview;
	/** Shows the Refined Metal that staff send. */
	onMetal: () => void;
	requirements: WithdrawalRequirementsResponse | undefined;
}) {
	const withdrawal = useWithdrawal(data, requirements);
	const { add, block, count, lines, picks, query, remove, stock, total } =
		withdrawal;
	const { gems } = data.wallets;
	const orders = useItemOrders();
	const [confirming, setConfirming] = useState(false);
	const [sheetOpen, setSheetOpen] = useState(false);
	const order = useWithdrawItems(() => {
		withdrawal.setPicks({});
		setSheetOpen(false);
	});
	const items = useMemo(
		() => query.data?.items.map(withdrawPickerItem),
		[query.data]
	);
	const closed = query.data ? deliveryBlock(stock) : null;
	const list = <PickList lines={lines} onAdd={add} onRemove={remove} />;
	const summary =
		lines.length > 0 ? <PickSummary gems={gems} total={total} /> : null;
	const action = (
		<OrderAction
			busy={order.isPending}
			onMetal={onMetal}
			onOrder={() => {
				setSheetOpen(false);
				setConfirming(true);
			}}
			withdrawal={withdrawal}
		/>
	);
	return (
		<div className="grid items-start gap-x-6 gap-y-4 lg:grid-cols-[minmax(0,1fr)_21.5rem]">
			<div className="min-w-0 space-y-4">
				{closed ? (
					<BlockNotice
						block={closed}
						className="lg:hidden"
						onMetal={onMetal}
						onTrim={withdrawal.trim}
					/>
				) : null}
				{shownItemOrders(orders.data?.items ?? [], Date.now()).map((shown) => (
					<ItemOrderCard key={shown.id} order={shown} />
				))}
				<ItemPicker
					empty={
						<p className="text-muted-foreground">
							{stock.readable
								? "Titan Bot has no items to give right now."
								: "The bot's items can't be read right now."}
						</p>
					}
					error={query.error}
					errorTitle="Couldn't load the items"
					items={items}
					loading={query.isPending}
					meta={(item) => (
						<CurrencyAmount amount={item.stock.gems} currency="gems" />
					)}
					onRetry={() => query.refetch()}
					onToggle={(item) => withdrawal.toggle(item.stock)}
					picked={Object.keys(picks)}
					remember="withdraw"
				/>
				<PicksBar
					onOpen={() => setSheetOpen(true)}
					open={sheetOpen}
					withdrawal={withdrawal}
				/>
			</div>
			<aside
				aria-label="Your withdrawal"
				className="hidden max-h-[calc(100dvh-var(--page-top)-1rem)] min-h-0 flex-col gap-3 rounded-2xl bg-card p-4 shadow-sm lg:sticky lg:top-(--page-top) lg:flex"
			>
				<div className="flex items-baseline justify-between gap-2">
					<h3 className="font-semibold text-lg">Your withdrawal</h3>
					{count > 0 ? (
						<span className="text-muted-foreground text-sm">
							{count} of {MAX_WITHDRAW_ITEMS} items
						</span>
					) : null}
				</div>
				<div className="-mx-1.5 min-h-0 overflow-y-auto overscroll-contain">
					{list}
				</div>
				{summary}
				{action}
			</aside>
			<BottomSheet
				aside={
					<span className="text-muted-foreground tabular-nums">{count}</span>
				}
				onOpenChange={setSheetOpen}
				open={sheetOpen && count > 0}
				title="Your withdrawal"
			>
				<SheetBody className="space-y-3 px-3 py-2">
					{list}
					{summary ? <div className="px-1.5">{summary}</div> : null}
				</SheetBody>
				<SheetFooter className="pb-[max(0.75rem,env(safe-area-inset-bottom))]">
					{action}
				</SheetFooter>
			</BottomSheet>
			<ConfirmOrder
				gems={gems}
				onConfirm={() => order.mutate({ picks, total })}
				onOpenChange={setConfirming}
				open={confirming && count > 0 && !block}
				withdrawal={withdrawal}
			/>
		</div>
	);
}

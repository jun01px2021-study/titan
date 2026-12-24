"use client";

// The picks of a withdrawal (#524): the card beside the items, the bar and
// bottom drawer on a phone, the order button and the last look.

import { MAX_WITHDRAW_ITEMS } from "@hype/contracts/item-withdrawals";
import { BottomSheet } from "@hype/ui/components/bottom-sheet";
import { Button } from "@hype/ui/components/button";
import { SheetBody, SheetFooter } from "@hype/ui/components/sheet-parts";
import type { ReactNode } from "react";

import { ConfirmDialog } from "@/components/core/confirm-button";
import { countLabel, formatNumberFull } from "@/lib/format";

import { BlockNotice, ExactGems, PickList, PickSummary } from "./picks-panel";
import type { Withdrawal } from "./use-withdrawal";

/** The order button, or the reason it is closed. */
export function OrderAction({
	busy,
	onOrder,
	withdrawal: { block, count, ready, total, trim },
}: {
	busy: boolean;
	onOrder: () => void;
	withdrawal: Withdrawal;
}) {
	if (block && ready) {
		return <BlockNotice block={block} onTrim={trim} />;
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
export function ConfirmOrder({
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
			description="The gems leave your balance now and the items are held for you. Staff check the order, then Titan Bot sends the items to your Steam trade URL. If the offer is declined, expires or is cancelled, your gems come back. If anything else goes wrong, staff look at your order."
			onConfirm={onConfirm}
			onOpenChange={onOpenChange}
			open={open}
			title={`Withdraw ${countLabel(count, "item")} for ${formatNumberFull(total)} gems?`}
		/>
	);
}

/** The way to the picks on a phone, always in reach. */
export function PicksBar({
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
		<div
			className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 md:bottom-4 lg:hidden"
			data-bottom-bar=""
		>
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

/** The picked items with their total and the order button. */
export function PicksCard({
	action,
	gems,
	withdrawal: { actions, count, lines, total },
}: {
	action: ReactNode;
	gems: number;
	withdrawal: Withdrawal;
}) {
	return (
		<section
			aria-label="Your withdrawal"
			className="flex min-h-0 flex-col gap-3 rounded-2xl bg-card p-4 shadow-sm"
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
				<PickList actions={actions} lines={lines} />
			</div>
			{count > 0 ? <PickSummary gems={gems} total={total} /> : null}
			{action}
		</section>
	);
}

/** The same picks in a bottom drawer on a phone. */
export function PicksSheet({
	action,
	gems,
	onOpenChange,
	open,
	withdrawal: { actions, count, lines, total },
}: {
	action: ReactNode;
	gems: number;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	withdrawal: Withdrawal;
}) {
	return (
		<BottomSheet
			aside={
				<span className="text-muted-foreground tabular-nums">{count}</span>
			}
			onOpenChange={onOpenChange}
			open={open && count > 0}
			title="Your withdrawal"
		>
			<SheetBody className="space-y-3 px-3 py-2">
				<PickList actions={actions} lines={lines} />
				<div className="px-1.5">
					<PickSummary gems={gems} total={total} />
				</div>
			</SheetBody>
			{action ? (
				<SheetFooter className="pb-[max(0.75rem,env(safe-area-inset-bottom))]">
					{action}
				</SheetFooter>
			) : null}
		</BottomSheet>
	);
}

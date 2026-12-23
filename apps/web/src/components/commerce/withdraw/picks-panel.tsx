"use client";

// The picked items of a withdrawal: a line each with its count, the total,
// and the order button or the reason it is closed (#524).

import type { WithdrawItem } from "@hype/contracts/item-withdrawals";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { MinusIcon, PlusIcon } from "lucide-react";
import Link from "next/link";

import { CurrencyIcon } from "@/components/core/currency-icon";
import { qualityColor } from "@/components/tf2/outpost/qualities";
import { TradeTile } from "@/components/tf2/outpost/trade-tile";
import { formatNumberFull } from "@/lib/format";

import type { PickLine, WithdrawBlock } from "./model";

/** Gems to the last one: what a player is about to pay is never shortened. */
export function ExactGems({
	className,
	value,
}: {
	className?: string;
	value: number;
}) {
	return (
		<span
			className={cn(
				"inline-flex items-center gap-1 whitespace-nowrap tabular-nums",
				className
			)}
		>
			<CurrencyIcon className="size-3.5" currency="gems" />
			{formatNumberFull(value)}
			<span className="sr-only"> gems</span>
		</span>
	);
}

function PickRow({
	line: { count, gems, item },
	onAdd,
	onRemove,
}: {
	line: PickLine;
	onAdd: (item: WithdrawItem) => void;
	onRemove: (key: string) => void;
}) {
	const short = count > item.available;
	return (
		<li
			className={cn(
				"flex items-center gap-2.5 rounded-xl p-1.5",
				short && "bg-warning/12"
			)}
		>
			<span className="w-12 shrink-0">
				<TradeTile
					paint={item.spec.paint}
					src={item.iconUrl}
					tone={qualityColor(item.spec.quality)}
				/>
			</span>
			<div className="min-w-0 flex-1 space-y-1">
				<div className="flex items-baseline justify-between gap-2">
					<p className="truncate font-medium text-sm" title={item.name}>
						{item.name}
					</p>
					<ExactGems className="shrink-0 font-semibold text-sm" value={gems} />
				</div>
				<div className="flex items-center justify-between gap-2">
					{short ? (
						<p className="text-warning text-xs">
							Only {item.available} free now
						</p>
					) : (
						<p className="flex items-center gap-1 text-muted-foreground text-xs">
							<ExactGems value={item.gems} /> each
						</p>
					)}
					<div className="flex shrink-0 items-center gap-1">
						<Button
							aria-label={`One less ${item.name}`}
							onClick={() => onRemove(item.key)}
							size="icon-sm"
							variant="outline"
						>
							<MinusIcon />
						</Button>
						<span className="w-6 text-center font-semibold text-sm tabular-nums">
							{count}
						</span>
						<Button
							aria-label={`One more ${item.name}`}
							disabled={count >= item.available}
							onClick={() => onAdd(item)}
							size="icon-sm"
							variant="outline"
						>
							<PlusIcon />
						</Button>
					</div>
				</div>
			</div>
		</li>
	);
}

export function PickList({
	lines,
	onAdd,
	onRemove,
}: {
	lines: readonly PickLine[];
	onAdd: (item: WithdrawItem) => void;
	onRemove: (key: string) => void;
}) {
	if (lines.length === 0) {
		return (
			<p className="py-6 text-center text-muted-foreground text-sm">
				Nothing picked yet. Tap an item to add it.
			</p>
		);
	}
	return (
		<ul className="space-y-1">
			{lines.map((line) => (
				<PickRow
					key={line.item.key}
					line={line}
					onAdd={onAdd}
					onRemove={onRemove}
				/>
			))}
		</ul>
	);
}

/** The total, and what it leaves of the player's gems. */
export function PickSummary({ gems, total }: { gems: number; total: number }) {
	const left = gems - total;
	return (
		<dl className="space-y-1.5 text-sm">
			<div className="flex items-baseline justify-between gap-3">
				<dt className="font-semibold text-base">Total</dt>
				<dd>
					<ExactGems className="font-bold text-lg" value={total} />
				</dd>
			</div>
			<div className="flex items-baseline justify-between gap-3 text-muted-foreground">
				<dt>Your gems after</dt>
				<dd>
					{left < 0 ? (
						<span className="font-medium text-destructive tabular-nums">
							{formatNumberFull(-left)} short
						</span>
					) : (
						<ExactGems value={left} />
					)}
				</dd>
			</div>
		</dl>
	);
}

/** Why ordering is closed and what lifts it: never a dead button. */
export function BlockNotice({
	block: { detail, fix, title },
	className,
	onMetal,
	onTrim,
}: {
	block: WithdrawBlock;
	className?: string;
	/** Shows the Refined Metal that staff send. */
	onMetal: () => void;
	/** Drops the picks that are no longer free. */
	onTrim: () => void;
}) {
	return (
		<div
			className={cn("space-y-2 rounded-xl bg-tint-strong p-3", className)}
			data-withdraw-block=""
			role="note"
		>
			<p className="font-semibold text-sm">{title}</p>
			<p className="text-muted-foreground text-sm">{detail}</p>
			{fix === "metal" ? (
				<Button onClick={onMetal} size="sm">
					Withdraw Refined Metal
				</Button>
			) : null}
			{fix === "trim" ? (
				<Button onClick={onTrim} size="sm">
					Remove them
				</Button>
			) : null}
			{fix === "tradeUrl" ? (
				<Button
					nativeButton={false}
					render={<Link href="/settings/privacy" />}
					size="sm"
				>
					Set it in settings
				</Button>
			) : null}
		</div>
	);
}

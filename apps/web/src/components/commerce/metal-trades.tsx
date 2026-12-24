"use client";

// Metal trades that staff confirmed by hand, on a withdrawal their gems may
// have paid: somebody looks each one up on Steam before the withdrawal goes out.
import type { BotMetalTrade } from "@hype/contracts/bot-exchange";
import { Textarea } from "@hype/ui/components/textarea";
import { useId } from "react";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { itemsLabel } from "@/components/tradebot/panel/view";
import { formatDateTime } from "@/lib/format";
import { MustConfirm } from "./must-confirm";

export const LOOKUP_NOTE_LABEL =
	"Who looked the metal trade up, when, and what Steam showed";
export const METAL_STILL_THERE =
	"The metal of every order listed here is still in the account";

/** The trades nobody has looked up yet. */
export const openTrades = (trades: BotMetalTrade[]): BotMetalTrade[] =>
	trades.filter((t) => t.lookup === null);

/** One trade: what it was, and what Steam showed or from when to look. */
export function MetalTradeText({ trade }: { trade: BotMetalTrade }) {
	const { lookup } = trade;
	return (
		<div
			className={
				lookup
					? "whitespace-normal break-words text-muted-foreground text-xs"
					: "whitespace-normal break-words text-destructive text-xs"
			}
		>
			<CurrencyAmount amount={trade.gems} currency="gems" /> from{" "}
			{itemsLabel("refined", trade.refined)}, confirmed by staff by hand (order{" "}
			{trade.orderId}).{" "}
			{lookup
				? `Looked up on Steam, written down by ${lookup.byName || "staff"} on ${formatDateTime(lookup.at)}: ${lookup.note}`
				: `Look the trade up on Steam from ${formatDateTime(trade.lookupFrom)}.`}
		</div>
	);
}

/** In the "Mark delivered" dialog: the trades, the note and the tick. */
export function MetalTradesField({
	checked,
	note,
	onChange,
	onNote,
	tooEarly,
	trades,
}: {
	checked: boolean;
	note: string;
	onChange: (checked: boolean) => void;
	onNote: (note: string) => void;
	tooEarly: boolean;
	trades: BotMetalTrade[];
}) {
	const id = useId();
	const list = (
		<div className="max-h-32 space-y-1 overflow-y-auto">
			{trades.map((trade) => (
				<MetalTradeText key={trade.orderId} trade={trade} />
			))}
		</div>
	);
	if (tooEarly) {
		return (
			<div className="space-y-2 rounded-lg bg-tint p-3 text-sm">
				<p>
					Steam can still take a metal trade of this player back, so this cannot
					be delivered yet. Other withdrawals of the player can be closed one by
					one.
				</p>
				{list}
			</div>
		);
	}
	if (openTrades(trades).length === 0) {
		return (
			<div className="space-y-2 rounded-lg bg-tint p-3 text-sm">{list}</div>
		);
	}
	return (
		<MustConfirm
			checked={checked}
			label={METAL_STILL_THERE}
			onChange={onChange}
		>
			<p>
				Somebody who can open the account must see on Steam that this metal is
				still there:
			</p>
			{list}
			<label className="block" htmlFor={id}>
				{LOOKUP_NOTE_LABEL}
			</label>
			<Textarea
				id={id}
				maxLength={500}
				onChange={(e) => onNote(e.target.value)}
				rows={3}
				value={note}
			/>
		</MustConfirm>
	);
}

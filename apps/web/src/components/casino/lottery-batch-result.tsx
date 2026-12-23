"use client";

import type { LotteryBatchResult } from "@hype/contracts/casino";
import { ShuffleIcon, TicketIcon } from "lucide-react";
import { BatchSummary } from "@/components/core/batch-result";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { formatNumber } from "@/lib/format";
import { countLabel, padTicket } from "./format";

const STOP_NOTE: Record<NonNullable<LotteryBatchResult["stop"]>, string> = {
	balance: "Stopped early: out of lucky coins.",
	tickets: "Stopped early: no free ticket numbers left.",
};

/** What one auto buy bought: the tickets, what they cost and the new odds. */
export function LotteryBatchSummary({
	result,
}: {
	result: LotteryBatchResult;
}) {
	const chance =
		result.ticketCount > 0 ? (result.myTickets / result.ticketCount) * 100 : 0;
	return (
		<BatchSummary
			headline={result.message}
			icon={ShuffleIcon}
			note={result.stop ? STOP_NOTE[result.stop] : undefined}
			stats={[
				`${countLabel(result.tickets.length, "ticket", "tickets")} of ${formatNumber(result.requested)} asked`,
				<span key="spent">
					<CurrencyAmount amount={result.spent} currency="luckycoins" /> spent
				</span>,
				<span key="left">
					<CurrencyAmount amount={result.luckycoins} currency="luckycoins" />{" "}
					left
				</span>,
				`${chance.toFixed(2)}% chance now`,
			]}
			success={result.tickets.length > 0}
		>
			<ul
				aria-label="Tickets bought"
				className="flex max-h-40 flex-wrap gap-1 overflow-y-auto"
			>
				{result.tickets.map((ticket) => (
					<li
						className="inline-flex items-center gap-1 rounded border border-success/50 bg-success/10 px-1.5 py-0.5 font-mono text-success text-xs tabular-nums"
						key={ticket}
					>
						<TicketIcon aria-hidden className="size-3" />
						{padTicket(ticket)}
					</li>
				))}
			</ul>
		</BatchSummary>
	);
}

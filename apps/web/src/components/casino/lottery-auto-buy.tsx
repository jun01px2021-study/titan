"use client";

import {
	LOTTERY_BATCH_MAX,
	type LotteryBatchResult,
} from "@hype/contracts/casino";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ShuffleIcon, TicketIcon } from "lucide-react";
import { useState } from "react";
import {
	BatchResultSheet,
	BatchSummary,
	LastResultButton,
	useBatchResult,
} from "@/components/core/batch-result";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { useInvalidateMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { formatNumber } from "@/lib/format";
import { LOTTERY_KEY } from "@/lib/live/query-keys";
import { toast } from "@/lib/toast";
import { countLabel, maxTicketPurchase, padTicket } from "./format";
import { QuickAmounts } from "./quick-stake-bar";

/** Ticket chips in "Auto buy" (1 lucky coin each). */
const TICKET_CHIPS = [10, 50, 100, 500];

type Mode = "random" | "row";

const MODES: { label: string; value: Mode }[] = [
	{ label: "Random numbers", value: "random" },
	{ label: "In a row", value: "row" },
];

/**
 * "Auto buy": N random free tickets in one request (#1226, the default), or
 * N consecutive numbers from a starting number. Both cost 1 lucky coin a
 * ticket and every ticket has the same odds.
 */
export function AutoBuyDialog({
	defaultStart,
	luckycoins,
	maxBatch,
	onBuy,
	onOpenChange,
	onRandom,
	open,
	pending,
}: {
	defaultStart: number;
	luckycoins: number;
	maxBatch: number;
	/** Consecutive tickets from `start`. */
	onBuy: (start: number, amount: number) => void;
	onOpenChange: (open: boolean) => void;
	/** `count` random free tickets. */
	onRandom: (count: number) => void;
	open: boolean;
	pending: boolean;
}) {
	const [mode, setMode] = useState<Mode>("random");
	const [amount, setAmount] = useState("");
	const [start, setStart] = useState("");
	const random = mode === "random";
	const startValue = Number(start || defaultStart);
	const amountValue = Number(amount);
	const cap = random ? LOTTERY_BATCH_MAX : maxBatch;
	const valid =
		Number.isInteger(amountValue) &&
		amountValue > 0 &&
		amountValue <= cap &&
		(random || (Number.isInteger(startValue) && startValue > 0));
	const affordable = maxTicketPurchase(luckycoins, cap);
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>How many tickets to automatically buy?</DialogTitle>
					<DialogDescription>
						{random
							? `Buys random free ticket numbers, up to ${formatNumber(LOTTERY_BATCH_MAX)} at once. Every ticket has the same chance whatever its number.`
							: "Buys consecutive ticket numbers from the starting number you choose. Numbers someone else already owns are skipped."}
					</DialogDescription>
				</DialogHeader>
				<fieldset aria-label="Which numbers" className="flex flex-wrap gap-1">
					{MODES.map((m) => (
						<Button
							aria-pressed={mode === m.value}
							key={m.value}
							onClick={() => setMode(m.value)}
							size="sm"
							type="button"
							variant={mode === m.value ? "default" : "outline"}
						>
							{m.label}
						</Button>
					))}
				</fieldset>
				<div className="grid gap-3 sm:grid-cols-2">
					<div className="space-y-1.5">
						<Label htmlFor="autobuy-amount">Number of tickets</Label>
						<Input
							id="autobuy-amount"
							inputMode="numeric"
							onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
							placeholder="100"
							value={amount}
						/>
					</div>
					{random ? null : (
						<div className="space-y-1.5">
							<Label htmlFor="autobuy-start">Starting ticket number</Label>
							<Input
								id="autobuy-start"
								inputMode="numeric"
								onChange={(e) => setStart(e.target.value.replace(/\D/g, ""))}
								placeholder={String(defaultStart)}
								value={start}
							/>
						</div>
					)}
				</div>
				<QuickAmounts
					chips={TICKET_CHIPS}
					label="Number of tickets"
					max={affordable}
					onChange={(n) => setAmount(String(n))}
					value={amountValue}
				/>
				<DialogFooter>
					<Button
						busy={pending}
						disabled={!valid}
						onClick={() =>
							random ? onRandom(amountValue) : onBuy(startValue, amountValue)
						}
					>
						{valid ? (
							<>
								{`Buy ${countLabel(amountValue, random ? "random ticket" : "ticket", random ? "random tickets" : "tickets")} for `}
								<CurrencyAmount amount={amountValue} currency="luckycoins" />
							</>
						) : (
							"Buy"
						)}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

/** The random auto buy request and its last answer. */
export function useRandomTickets(
	lotteryId: string | undefined,
	done: () => void
) {
	const queryClient = useQueryClient();
	const invalidateMe = useInvalidateMe();
	const state = useBatchResult<LotteryBatchResult>();
	const mutation = useMutation({
		mutationFn: (count: number) =>
			api.post<LotteryBatchResult>(
				`/api/casino/lottery/${lotteryId}/tickets/random`,
				{ count }
			),
		onError: (error) => toast.error(error.message),
		onMutate: () => state.clear(),
		onSuccess: (res) => {
			state.show(res);
			done();
			queryClient.invalidateQueries({ queryKey: LOTTERY_KEY });
			invalidateMe();
		},
	});
	return { mutation, state };
}

export type RandomTickets = ReturnType<typeof useRandomTickets>;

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

/** Where the last auto buy shows: inline on a computer, a bottom sheet on a phone. */
export function LotteryBatchResultView({ random }: { random: RandomTickets }) {
	return (
		<>
			<LastResultButton state={random.state} />
			<BatchResultSheet state={random.state} title="Auto buy">
				{(result) => <LotteryBatchSummary result={result} />}
			</BatchResultSheet>
		</>
	);
}

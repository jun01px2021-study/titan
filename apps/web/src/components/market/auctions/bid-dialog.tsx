"use client";

import {
	auctionPhase,
	bidProblem,
	bidSuggestions,
	chargedBid,
	holdForBid,
	msLeft,
	nextMinBid,
	toCents,
	toInput,
	winningBid,
} from "@hype/contracts/auction-rules";
import { shownCopyName } from "@hype/contracts/shiny";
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
import { cn } from "@hype/ui/lib/utils";
import { type ReactNode, useState } from "react";
import { GetCurrencyButton } from "@/components/commerce/swap/get-currency-button";
import { CreditsIcon } from "@/components/core/currency-icon";
import { Credits } from "@/components/core/num";
import { ItemTile } from "@/components/items/item-tile";
import { ColouredText } from "@/components/name-tags/coloured-text";
import { useFormErrors } from "@/hooks/use-form-errors";

import { clockText } from "./auction-clock";
import { bidProblemText } from "./auction-copy";
import type { Auction } from "./types";
import { auctionHref, bidKeep } from "./views";

/** The submit button: the amount charged, and whether it buys the item. */
function submitLabel(charged: number | null, buysOut: boolean): ReactNode {
	if (charged === null) {
		return "Place bid";
	}
	return (
		<>
			{buysOut ? "Buy now for" : "Place bid of"}
			<Credits cents={charged} />
		</>
	);
}

/** The item, its current or starting price and the time left. */
function BidItemLine({
	auction,
	closing,
	now,
}: {
	auction: Auction;
	closing: boolean;
	now: number;
}) {
	return (
		<div className="flex items-center gap-3">
			<ItemTile item={auction.item} preview={false} size={48} tooltip={false} />
			<div className="min-w-0 text-sm">
				<p className="truncate font-medium">
					{auction.item.quality}{" "}
					<ColouredText text={shownCopyName(auction.item)} />
				</p>
				<p className="text-muted-foreground tabular-nums">
					{auction.currentBid === null ? "Starts at " : "Current bid "}
					<Credits cents={auction.currentBid ?? auction.startPrice} />,{" "}
					<span className={cn(closing && "font-semibold text-warning")}>
						{clockText(msLeft(auction, now))} left
					</span>
				</p>
			</div>
		</div>
	);
}

/** What is held now, the balance after and when the hold comes back. */
function BidHoldFacts({
	stake,
	hold,
	credits,
	buysOut,
}: {
	stake: Auction["viewer"];
	hold: number | null;
	credits: number;
	buysOut: boolean;
}) {
	return (
		<dl className="space-y-1.5 rounded-xl bg-muted px-3 py-2.5 text-sm">
			<div className="flex justify-between gap-3">
				<dt className="text-muted-foreground">
					{stake?.leading ? (
						<>
							Held now, on top of your <Credits cents={stake.myBid ?? 0} />
						</>
					) : (
						"Held now"
					)}
				</dt>
				<dd className="font-semibold tabular-nums">
					{hold === null ? "None" : <Credits cents={hold} />}
				</dd>
			</div>
			<div className="flex justify-between gap-3">
				<dt className="text-muted-foreground">Balance after</dt>
				<dd className="tabular-nums">
					{hold !== null && hold > credits ? (
						<>
							You need <Credits cents={hold - credits} /> more
						</>
					) : (
						<Credits cents={credits - (hold ?? 0)} />
					)}
				</dd>
			</div>
			<div className="flex justify-between gap-3">
				<dt className="text-muted-foreground">Comes back</dt>
				<dd>{buysOut ? "No, you buy the item" : "When you are outbid"}</dd>
			</div>
		</dl>
	);
}

/**
 * "Place a bid": the amount, what is held from the balance now and when it
 * comes back. The minimum follows the auction while the dialog is open: if
 * someone bids first, the dialog says so instead of failing on submit.
 * Mount it with a new `key` per opening, so it starts from the minimum bid,
 * or from `start`: the bid the player went to get credits for (#2057).
 */
export function BidDialog({
	open,
	onOpenChange,
	auction,
	credits,
	now,
	pending = false,
	start = 0,
	onSubmit,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	auction: Auction;
	/** The viewer's spendable credits, in cents. */
	credits: number;
	now: number;
	pending?: boolean;
	/** The first amount in cents; the minimum bid when that is more. */
	start?: number;
	/** The bid in cents, already checked against the rules. */
	onSubmit: (amount: number) => void;
}) {
	const min = nextMinBid(auction);
	const [amount, setAmount] = useState(() => toInput(Math.max(min, start)));
	const [seenMin, setSeenMin] = useState(min);
	const form = useFormErrors();
	const stake = auction.viewer;
	const cents = toCents(amount);
	const charged = cents === null ? null : chargedBid(cents, auction);
	const hold = charged === null ? null : holdForBid(charged, stake);
	const problem = bidProblem({ amount: cents, auction, credits, now });
	const closing = auctionPhase(auction, now) === "closing";
	// The buyout, or without one the item's price cap: it wins at once.
	const top = winningBid(auction);
	const buysOut = charged !== null && charged === top;
	const pick = (value: number) => {
		setAmount(toInput(value));
		setSeenMin(min);
		form.clear("bid-amount");
	};

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>
						{stake?.leading ? "Raise your bid" : "Place a bid"}
					</DialogTitle>
					<DialogDescription>
						Your bid is held from your balance. It comes back the moment someone
						outbids you. If you win, it pays for the item.
					</DialogDescription>
				</DialogHeader>
				<BidItemLine auction={auction} closing={closing} now={now} />
				{min === seenMin ? null : (
					<p
						className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-warning/10 px-3 py-2 text-sm"
						role="status"
					>
						Someone just bid. The minimum is now <Credits cents={min} />.
						<Button onClick={() => pick(min)} size="sm" variant="outline">
							Use
							<Credits cents={min} />
						</Button>
					</p>
				)}
				<form
					className="space-y-4"
					noValidate
					onSubmit={form.onSubmit(
						() => {
							if (charged !== null) {
								onSubmit(charged);
							}
						},
						() => ({
							"bid-amount": problem
								? bidProblemText(problem, { credits, hold: hold ?? 0, min })
								: null,
						})
					)}
				>
					<div className="space-y-1.5">
						<Label htmlFor="bid-amount">
							<CreditsIcon className="size-3.5" />
							Your bid ($)
						</Label>
						<Input
							id="bid-amount"
							inputMode="decimal"
							onChange={(e) => {
								setAmount(e.target.value);
								form.clear("bid-amount");
							}}
							value={amount}
							{...form.invalid("bid-amount")}
						/>
						{form.error("bid-amount")}
						<div className="flex flex-wrap gap-1.5 pt-0.5">
							{bidSuggestions(auction).map((value, index) => (
								<Button
									aria-pressed={cents === value}
									className="aria-pressed:bg-brand aria-pressed:text-brand-foreground"
									key={value}
									onClick={() => pick(value)}
									size="sm"
									type="button"
									variant="outline"
								>
									{index === 0 ? "Minimum " : ""}
									<Credits cents={value} />
								</Button>
							))}
						</div>
					</div>
					<BidHoldFacts
						buysOut={buysOut}
						credits={credits}
						hold={hold}
						stake={stake}
					/>
					{closing && !buysOut ? (
						<p className="text-muted-foreground text-xs">
							Final 5 minutes: this bid sets the clock back to 5:00.
						</p>
					) : null}
					{top === null ? null : (
						<p className="text-muted-foreground text-xs">
							A bid of <Credits cents={top} /> or more wins the item at once for{" "}
							<Credits cents={top} />.
						</p>
					)}
					<DialogFooter>
						{problem === "funds" && charged !== null && hold !== null ? (
							<GetCurrencyButton
								amount={hold - credits}
								back={auctionHref(auction.id)}
								currency="credits"
								keep={bidKeep(auction.id, charged)}
							/>
						) : (
							<Button busy={pending} type="submit">
								{submitLabel(charged, buysOut)}
							</Button>
						)}
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

"use client";

import { coinsText } from "@hype/contracts/coinflip";
import {
	type PlaceVoteBetResult,
	VOTE_BET_REFUND_TEXT,
	type VoteBetsView,
} from "@hype/contracts/vote-bets";
import { Button } from "@hype/ui/components/button";
import { Label } from "@hype/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@hype/ui/components/radio-group";
import { useMutation } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import {
	isAdultGateClosed,
	withAdultCheck,
} from "@/components/age/adult-check";
import { useIsMinor } from "@/components/age/use-minor";
import { CoinStakeDialog } from "@/components/coinflip/coin-stake-dialog";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { Num } from "@/components/core/num";
import { RelativeTime } from "@/components/site/relative-time";
import { useInvalidateMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";
import { errorMessage } from "./client";
import type { VoteDetail } from "./types";

const ROW_CLASS = "flex items-center gap-3 rounded-lg bg-tint p-3 font-normal";

const Coins = ({ amount }: { amount: number }) => (
	<CurrencyAmount amount={amount} currency="luckycoins" />
);

const Line = ({ children }: { children: ReactNode }) => (
	<p className="text-muted-foreground text-sm">{children}</p>
);

/**
 * The bets on the outcome of a vote (#397): the pool, the player's own bet and
 * the form while bets are open. Coins per option only come with the results.
 * Nothing on a vote without bets, or for players under 18.
 */
export function VoteBets({
	detail,
	onChanged,
}: {
	detail: VoteDetail;
	onChanged: () => void;
}) {
	const minor = useIsMinor();
	const { bets } = detail;
	if (!bets || minor) {
		return null;
	}
	return (
		<section className="space-y-3">
			<div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
				<h2 className="font-medium text-sm">Bets</h2>
				<p className="text-muted-foreground text-xs">
					<Coins amount={bets.coins} /> from <Num value={bets.betCount} />{" "}
					{bets.betCount === 1 ? "player" : "players"}
					{bets.bettingOpen ? (
						<>
							{" · "}
							<RelativeTime date={bets.closesAt} prefix="Bets close" />
						</>
					) : null}
				</p>
			</div>
			{bets.bettingOpen && detail.me && !bets.own ? (
				<BetForm bets={bets} detail={detail} onChanged={onChanged} />
			) : (
				<BetState bets={bets} detail={detail} />
			)}
		</section>
	);
}

const optionText = (detail: VoteDetail, id: string | null) =>
	detail.options.find((option) => option.id === id)?.text ?? "";

const totalOf = (bets: VoteBetsView, optionId: string) =>
	bets.totals?.find((total) => total.optionId === optionId)?.coins ?? 0;

/** Coins on every option, once the results are not hidden from the viewer. */
function Totals({ bets, detail }: { bets: VoteBetsView; detail: VoteDetail }) {
	if (!bets.totals || bets.betCount === 0) {
		return null;
	}
	return (
		<ul className="space-y-1 text-sm">
			{detail.options.map((option) => (
				<li className="flex items-center justify-between gap-3" key={option.id}>
					<span className="min-w-0 truncate">{option.text}</span>
					<Coins amount={totalOf(bets, option.id)} />
				</li>
			))}
		</ul>
	);
}

/** Where the bets stand, for whoever cannot bet now. */
function BetState({
	bets,
	detail,
}: {
	bets: VoteBetsView;
	detail: VoteDetail;
}) {
	return (
		<div className="space-y-3 rounded-lg bg-tint p-4">
			<Line>{stateText(bets, detail)}</Line>
			<OwnBet bets={bets} detail={detail} />
			<Totals bets={bets} detail={detail} />
		</div>
	);
}

function stateText(bets: VoteBetsView, detail: VoteDetail): string {
	if (bets.status === "refunded" && bets.refund) {
		const why = VOTE_BET_REFUND_TEXT[bets.refund];
		return bets.betCount > 0 ? `${why} Every bet was given back.` : why;
	}
	if (bets.status === "settled") {
		const winner = optionText(detail, bets.winnerOptionId);
		return winner
			? `"${winner}" won. Everyone who bet on it shared the pool.`
			: "The winners shared the pool.";
	}
	if (!detail.votingOpen) {
		return "The bets are paid in a few minutes.";
	}
	if (!bets.bettingOpen) {
		return "Bets are closed. They are paid when the vote ends.";
	}
	return bets.own
		? "You made this vote, so you can't bet on it."
		: "Log in to bet Lucky Coins on an option.";
}

function OwnBet({ bets, detail }: { bets: VoteBetsView; detail: VoteDetail }) {
	const { mine } = bets;
	if (!mine) {
		return null;
	}
	return (
		<p className="text-sm">
			Your bet: <Coins amount={mine.coins} /> on{" "}
			{optionText(detail, mine.optionId)}.
			{mine.status === "won" ? (
				<>
					{" "}
					You got <Coins amount={mine.payout} />.
				</>
			) : null}
			{mine.status === "lost" ? " You lost it." : null}
		</p>
	);
}

/** Pick an option and put coins on it; a player with a bet only adds coins. */
function BetForm({
	bets,
	detail,
	onChanged,
}: {
	bets: VoteBetsView;
	detail: VoteDetail;
	onChanged: () => void;
}) {
	const { mine } = bets;
	const [picked, setPicked] = useState("");
	const [open, setOpen] = useState(false);
	const attempt = useAttemptKey();
	const invalidateMe = useInvalidateMe();
	const optionId = mine?.optionId ?? picked;
	const place = useMutation({
		mutationFn: (coins: number) => {
			const body = { coins, optionId };
			return withAdultCheck(
				() =>
					api.post<PlaceVoteBetResult>(
						`/api/workshop/votes/${detail.vote.id}/bets`,
						body,
						{ idempotencyKey: attempt.keyFor(body) }
					),
				"arcade"
			);
		},
		onError: (error) => {
			attempt.settle(error);
			if (!isAdultGateClosed(error)) {
				toast.error(errorMessage(error));
				onChanged();
			}
		},
		onSuccess: (bet) => {
			attempt.reset();
			setOpen(false);
			toast.success(`Your bet: ${coinsText(bet.coins)}.`);
			invalidateMe();
			onChanged();
		},
	});
	return (
		<>
			{mine ? (
				<div className="space-y-3 rounded-lg bg-tint p-4">
					<OwnBet bets={bets} detail={detail} />
					<Totals bets={bets} detail={detail} />
				</div>
			) : (
				<RadioGroup
					aria-label="Option to bet on"
					onValueChange={(value) => setPicked(String(value))}
					value={picked}
				>
					{detail.options.map((option) => (
						<Label className={ROW_CLASS} key={option.id}>
							<RadioGroupItem value={option.id} />
							<span className="min-w-0 flex-1">{option.text}</span>
							{bets.totals ? <Coins amount={totalOf(bets, option.id)} /> : null}
						</Label>
					))}
				</RadioGroup>
			)}
			<div className="flex flex-wrap items-center justify-between gap-2">
				<p className="min-w-0 flex-1 text-muted-foreground text-xs">
					The winners share the whole pool. A bet can't be changed or taken
					back.
				</p>
				<Button disabled={!optionId} onClick={() => setOpen(true)}>
					{mine ? "Add coins" : "Bet"}
				</Button>
			</div>
			<CoinStakeDialog
				actions={(coins) => (
					<Button
						busy={place.isPending}
						disabled={coins === null}
						onClick={() => {
							if (coins !== null) {
								place.mutate(coins);
							}
						}}
					>
						{mine ? "Add coins" : "Bet"}
					</Button>
				)}
				description="If this option gets the most votes, you share the pool with everyone who bet on it."
				onOpenChange={setOpen}
				open={open}
				title={`Bet on "${optionText(detail, optionId)}"`}
			/>
		</>
	);
}

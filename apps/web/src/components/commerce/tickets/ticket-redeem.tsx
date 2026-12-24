"use client";

import type {
	RewardTicketRedeemResult,
	RewardTicketSummary,
} from "@hype/contracts/reward-tickets";
import { Button } from "@hype/ui/components/button";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";

import { toastError } from "@/components/commerce/use-api-error";
import { ConfirmDialog } from "@/components/core/confirm-button";
import { TicketsIcon } from "@/components/core/currency-icon";
import { SIDE_TITLE } from "@/components/site/section-title";
import { ApiError, api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { countLabel, formatDate } from "@/lib/format";
import { NEWS_KEY } from "@/lib/live/query-keys";
import { toast } from "@/lib/toast";

import { LEDGER_KEY, SUMMARY_KEY, WALLETS_KEY } from "./query-keys";
import { activeUntil, endAfterRedeem } from "./ticket-math";

/** Redeems at the price on screen; a price that changed is never charged. */
function useRedeem({
	redeemCost,
	redeemDays,
}: RewardTicketSummary["settings"]) {
	const queryClient = useQueryClient();
	const attempt = useAttemptKey();
	return useMutation({
		mutationFn: () => {
			const body = { cost: redeemCost, days: redeemDays };
			return api.post<RewardTicketRedeemResult>(
				"/api/commerce/tickets/redeem",
				body,
				{ idempotencyKey: attempt.keyFor(body) }
			);
		},
		onError: (error) => {
			attempt.settle(error);
			if (error instanceof ApiError && error.code === "PRICE_CHANGED") {
				toast.error("The Titan+ price just changed. Check it and try again.");
				queryClient.invalidateQueries({ queryKey: SUMMARY_KEY });
				return;
			}
			toastError(error);
		},
		onSuccess: (res) => {
			attempt.reset();
			toast.success(
				res.plusUntil
					? `Redeemed. Your Titan+ now ends on ${formatDate(res.plusUntil)}.`
					: "Redeemed."
			);
			queryClient.invalidateQueries({ queryKey: SUMMARY_KEY });
			queryClient.invalidateQueries({ queryKey: WALLETS_KEY });
			queryClient.invalidateQueries({ queryKey: LEDGER_KEY });
			queryClient.invalidateQueries({ queryKey: NEWS_KEY });
		},
	});
}

/** What a redemption gives, until when, and the button once it is covered. */
export function TicketRedeem({ summary }: { summary: RewardTicketSummary }) {
	const redeem = useRedeem(summary.settings);
	const { redeemCost: cost, redeemDays } = summary.settings;
	const price = countLabel(cost, "ticket");
	const span = countLabel(redeemDays, "day");
	const short = Math.max(cost - summary.balance, 0);
	const until = activeUntil(summary.plusUntil);
	const end = formatDate(endAfterRedeem(summary.plusUntil, redeemDays));
	return (
		<section
			aria-labelledby="redeem-heading"
			className="flex flex-col gap-4 rounded-xl bg-card p-5 sm:p-6"
		>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h2 className={SIDE_TITLE} id="redeem-heading">
					{span} of Titan+
				</h2>
				<span className="flex items-center gap-1.5 font-medium text-sm tabular-nums">
					<TicketsIcon />
					{price}
				</span>
			</div>
			<dl className="space-y-1.5 text-sm">
				<div className="flex justify-between gap-3">
					<dt className="text-muted-foreground">Titan+ now</dt>
					<dd>{until ? `Ends on ${formatDate(until)}` : "Not active"}</dd>
				</div>
				<div className="flex justify-between gap-3">
					<dt className="text-muted-foreground">After you redeem</dt>
					<dd className="font-medium">Ends on {end}</dd>
				</div>
			</dl>
			<div className="mt-auto space-y-3">
				{short > 0 ? (
					<Button
						className="w-full"
						nativeButton={false}
						render={<a href="#earn" />}
						variant="outline"
					>
						Earn {countLabel(short, "more ticket")}
					</Button>
				) : (
					<ConfirmDialog
						confirmLabel={`Redeem ${price}`}
						description={`Your Titan+ will end on ${end}. You will have ${countLabel(summary.balance - cost, "ticket")} left. This cannot be undone.`}
						onConfirm={() => redeem.mutate()}
						title={`Redeem ${price} for ${span} of Titan+?`}
						trigger={
							<Button
								busy={redeem.isPending}
								className="w-full"
								variant="plus"
							/>
						}
					>
						{redeem.isPending ? "Redeeming…" : `Redeem ${price}`}
					</ConfirmDialog>
				)}
				<p className="text-muted-foreground text-xs">
					Tickets only buy Titan+ time, never gems or credits.{" "}
					<Link className="underline underline-offset-4" href="/plus">
						See what Titan+ gives you
					</Link>
				</p>
			</div>
		</section>
	);
}

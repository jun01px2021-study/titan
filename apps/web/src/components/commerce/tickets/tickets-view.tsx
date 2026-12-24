"use client";

import type { RewardTicketSummary } from "@hype/contracts/reward-tickets";
import { Skeleton } from "@hype/ui/components/skeleton";
import { cn } from "@hype/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";

import { PageContainer, PageHeader } from "@/components/site/page-header";
import { QueryError } from "@/components/site/query-state";
import { SignInRequired } from "@/components/site/sign-in-required";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";

import { SUMMARY_KEY } from "./query-keys";
import { TicketBalance } from "./ticket-balance";
import { TicketEarn } from "./ticket-earn";
import { TicketLatest } from "./ticket-latest";
import { TicketPending } from "./ticket-pending";
import { TicketRedeem } from "./ticket-redeem";

function TicketsBody() {
	const { data, error, isPending, refetch } = useQuery({
		queryFn: () => api.get<RewardTicketSummary>("/api/commerce/tickets"),
		queryKey: SUMMARY_KEY,
	});
	if (error && !data) {
		return (
			<QueryError
				error={error}
				onRetry={() => refetch()}
				title="Couldn't load your tickets"
			/>
		);
	}
	if (isPending || !data) {
		return (
			<div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
				<Skeleton className="h-56 w-full rounded-xl" />
				<Skeleton className="h-56 w-full rounded-xl" />
			</div>
		);
	}
	return (
		<div className="space-y-8">
			<div
				className={cn(
					"grid gap-4",
					!data.plusLifetime && "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
				)}
			>
				<TicketBalance summary={data} />
				{data.plusLifetime ? null : <TicketRedeem summary={data} />}
			</div>
			<TicketPending pending={data.pending} />
			<TicketEarn settings={data.settings} />
			<TicketLatest />
		</div>
	);
}

/**
 * /inventory/tickets: the balance and the way to the next Titan+ redemption
 * first, then what waits for staff, how to earn and the latest entries. The
 * full history is the ledger of every currency, at /bank/history. The root
 * layout seeds `useMe` from the server, so the first response already knows
 * who is signed in.
 */
export function TicketsView() {
	const { data: me } = useMe();
	return (
		<PageContainer>
			<PageHeader
				description="Earn tickets for approved reports and accepted Workshop items, then redeem them for Titan+ time."
				title="Reward tickets"
			/>
			{me ? (
				<TicketsBody />
			) : (
				<SignInRequired
					callbackURL="/inventory/tickets"
					description="Sign in with Steam to see your tickets and redeem them."
				/>
			)}
		</PageContainer>
	);
}

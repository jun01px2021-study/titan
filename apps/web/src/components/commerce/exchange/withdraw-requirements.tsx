"use client";

import { withdrawalRequirementText } from "@hype/contracts/withdrawal-limits";
import type {
	WithdrawalRequirement,
	WithdrawalRequirementsResponse,
} from "@hype/contracts/withdrawal-requirements";
import { cn } from "@hype/ui/lib/utils";
import { type UseQueryResult, useQuery } from "@tanstack/react-query";
import { CircleCheckIcon, CircleDashedIcon } from "lucide-react";

import { QueryState, SkeletonList } from "@/components/site/query-state";
import { api } from "@/lib/api-client";

/** What the player needs to withdraw, as the server checks it (#1695). */
export function useWithdrawRequirements() {
	return useQuery({
		queryFn: () =>
			api.get<WithdrawalRequirementsResponse>(
				"/api/commerce/exchange/requirements"
			),
		// Under the commerce key: placing an order refreshes the daily limit.
		queryKey: ["commerce", "exchange", "requirements"],
	});
}

/** Refined the player may still withdraw today, to the last scrap. */
export function dailyRoom(data: WithdrawalRequirementsResponse): number {
	const limit = data.requirements.find((r) => r.key === "dailyLimit");
	return Math.max(0, (limit?.need ?? 0) - (limit?.have ?? 0));
}

/** The same in whole refined; 0 until it is known. */
export const dailyLeft = (
	data: WithdrawalRequirementsResponse | undefined
): number => (data ? Math.floor(dailyRoom(data)) : 0);

function RequirementRow({
	requirement,
}: {
	requirement: WithdrawalRequirement;
}) {
	const met = requirement.state === "met";
	const { detail, title } = withdrawalRequirementText(requirement);
	const Icon = met ? CircleCheckIcon : CircleDashedIcon;
	return (
		<li className="flex gap-2.5">
			<Icon
				aria-hidden
				className={cn(
					"mt-0.5 size-4 shrink-0",
					met ? "text-success" : "text-warning"
				)}
			/>
			<div className="min-w-0">
				<p className="font-medium">
					{title}
					<span className="sr-only">{met ? ": met" : ": not met yet"}</span>
				</p>
				<p className="text-muted-foreground text-xs">{detail}</p>
			</div>
		</li>
	);
}

/** Every requirement with a tick, or what is still missing. */
export function WithdrawRequirements({
	query,
}: {
	query: UseQueryResult<WithdrawalRequirementsResponse>;
}) {
	const { data } = query;
	return (
		<section
			aria-labelledby="withdraw-requirements"
			className="space-y-3 rounded-lg bg-tint p-3 text-sm"
		>
			<h3 className="font-semibold" id="withdraw-requirements">
				{data?.allowed ? "You can withdraw" : "What you need to withdraw"}
			</h3>
			<QueryState
				empty={null}
				error={query.error}
				isEmpty={false}
				loading={query.isPending}
				onRetry={query.refetch}
				skeleton={<SkeletonList className="h-9" count={4} />}
			>
				<ul className="grid gap-3 sm:grid-cols-2">
					{data?.requirements.map((r) => (
						<RequirementRow key={r.key} requirement={r} />
					))}
				</ul>
			</QueryState>
		</section>
	);
}

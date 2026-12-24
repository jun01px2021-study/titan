"use client";

import { withdrawalRequirementText } from "@hype/contracts/withdrawal-limits";
import type {
	WithdrawalRequirement,
	WithdrawalRequirementsResponse,
} from "@hype/contracts/withdrawal-requirements";
import { cn } from "@hype/ui/lib/utils";
import { type UseQueryResult, useQuery } from "@tanstack/react-query";
import { CircleCheckIcon, CircleDashedIcon } from "lucide-react";

import { QueryView } from "@/components/site/query-state";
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

/** The full list as a new player reads it: only the skeleton's layout. */
const SAMPLE_REQUIREMENTS: WithdrawalRequirementsResponse = {
	allowed: false,
	requirements: [
		{ have: null, key: "steam", need: null, state: "met" },
		{ have: 10, key: "level", need: 25, state: "missing" },
		{ have: 5, key: "playtime", need: 10, state: "missing" },
		{ have: 100, key: "accountAge", need: 14, state: "met" },
		{ have: null, key: "titanBan", need: null, state: "met" },
		{ have: null, key: "tradeBan", need: null, state: "met" },
		{ have: null, key: "steamBan", need: null, state: "met" },
		{ have: 0, key: "reputation", need: 0, state: "met" },
		{ have: 0, key: "gems", need: 0, state: "met" },
		{ have: 0, key: "dailyLimit", need: 10, state: "met" },
	],
};

/** Every requirement with a tick, or what is still missing. */
export function WithdrawRequirements({
	query,
	title,
}: {
	query: UseQueryResult<WithdrawalRequirementsResponse>;
	title: string;
}) {
	return (
		<section
			aria-labelledby="withdraw-requirements"
			className="space-y-3 rounded-lg bg-tint p-3 text-sm"
		>
			<h3 className="font-semibold" id="withdraw-requirements">
				{title}
			</h3>
			<QueryView
				data={query.data}
				error={query.error}
				label="Loading what you need to withdraw"
				loading={query.isPending}
				onRetry={query.refetch}
				sample={SAMPLE_REQUIREMENTS}
			>
				{({ requirements }) => (
					<ul className="grid gap-3 sm:grid-cols-2">
						{requirements.map((r) => (
							<RequirementRow key={r.key} requirement={r} />
						))}
					</ul>
				)}
			</QueryView>
		</section>
	);
}

"use client";

// Admin: the name, the boss and the community goal of the running season and
// the next ones (#534). The dates follow the month clock; only the running end
// moves (./season-end-admin.tsx). Saved with a reason (audited).
import type {
	SeasonPlan,
	SeasonPlanInput,
	SeasonPlans,
} from "@hype/contracts/season-plans";
import { Badge } from "@hype/ui/components/badge";
import { Button } from "@hype/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { toastError } from "@/components/commerce/use-api-error";
import { QueryState, SkeletonList } from "@/components/site/query-state";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

import { BASE } from "./admin-shared";
import { formatDateRange } from "./format";
import { SeasonPlanForm } from "./season-plan-form";
import { bossWords, goalWords, SEASON_PLANS_KEY } from "./season-plan-model";
import { Section, SectionEmpty } from "./section";

function PlanRow({ onEdit, plan }: { onEdit: () => void; plan: SeasonPlan }) {
	return (
		<li className="flex items-start justify-between gap-3 px-3 py-2.5">
			<div className="min-w-0 space-y-1">
				<p className="flex flex-wrap items-center gap-2 font-medium text-sm">
					<span className="wrap-anywhere">{plan.name}</span>
					{plan.running ? <Badge>Running</Badge> : null}
					{plan.ownName ? (
						<span className="font-normal text-muted-foreground text-xs">
							Season {plan.number}
						</span>
					) : null}
				</p>
				<p className="text-muted-foreground text-xs">
					{formatDateRange(plan.startsAt, plan.endsAt)}
				</p>
				<dl className="grid grid-cols-[auto_1fr] gap-x-2 text-xs">
					<dt className="text-muted-foreground">Boss</dt>
					<dd>{bossWords(plan.boss)}</dd>
					<dt className="text-muted-foreground">Goal</dt>
					<dd className="tabular-nums">{goalWords(plan)}</dd>
				</dl>
			</div>
			<Button
				aria-label={`Edit ${plan.name}`}
				onClick={onEdit}
				size="sm"
				variant="secondary"
			>
				Edit
			</Button>
		</li>
	);
}

export function SeasonPlansAdmin() {
	const queryClient = useQueryClient();
	const router = useRouter();
	const attempt = useAttemptKey();
	const [editing, setEditing] = useState<SeasonPlan | null>(null);
	const plans = useQuery({
		queryFn: () => api.get<SeasonPlans>(`${BASE}/season-plans`),
		queryKey: SEASON_PLANS_KEY,
	});
	const save = useMutation({
		mutationFn: (v: { input: SeasonPlanInput; number: number }) =>
			api.put<SeasonPlans>(`${BASE}/season-plans/${v.number}`, v.input, {
				idempotencyKey: attempt.keyFor(v),
			}),
		onError: (error) => {
			attempt.settle(error);
			toastError(error);
		},
		onSuccess: (res) => {
			attempt.reset();
			queryClient.setQueryData(SEASON_PLANS_KEY, res);
			// The other sections of this tab, and the battle passes, show the name.
			queryClient.invalidateQueries({ queryKey: ["progression", "seasons"] });
			router.refresh();
			toast.success("Season saved");
			setEditing(null);
		},
	});
	const items = plans.data?.items ?? [];
	return (
		<Section
			description="The name, the boss and the community goal of this season and the next ones. A season starts when the one before it ends, and a finished season never changes."
			title="Season settings"
		>
			<QueryState
				empty={<SectionEmpty>No season has started yet.</SectionEmpty>}
				error={plans.data ? undefined : plans.error}
				errorTitle="Couldn't load the seasons"
				isEmpty={items.length === 0}
				loading={plans.isPending}
				onRetry={plans.refetch}
				skeleton={
					<div className="grid gap-2 p-3">
						<SkeletonList className="h-20" count={4} />
					</div>
				}
			>
				<ul className="divide-y">
					{items.map((plan) => (
						<PlanRow
							key={plan.number}
							onEdit={() => setEditing(plan)}
							plan={plan}
						/>
					))}
				</ul>
			</QueryState>
			{editing ? (
				<SeasonPlanForm
					busy={save.isPending}
					key={editing.number}
					onClose={() => setEditing(null)}
					onSave={(input) => save.mutate({ input, number: editing.number })}
					plan={editing}
				/>
			) : null}
		</Section>
	);
}

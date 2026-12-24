"use client";

// The card players will get, while staff type (#1699): the server builds the
// contract the same way as when it is saved, and the card is the one of the
// Contracts page.
import type {
	DailyContractBody,
	DailyContractPreview,
} from "@hype/contracts/daily-contracts";
import { cn } from "@hype/ui/lib/utils";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { ContractCard } from "@/components/contracts-hub/contract-card";
import { RewardRow } from "@/components/contracts-hub/reward-row";
import { BLANK } from "@/components/contracts-hub/sample-parts";
import type { HubActions, HubContract } from "@/components/contracts-hub/types";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/error-message";

import { DAILY_ADMIN } from "./daily-draft";

const nothing = () => undefined;

/** The card shows no buttons without a viewer. */
const NO_ACTIONS: HubActions = {
	onClaim: nothing,
	onDrop: nothing,
	onPin: nothing,
	onReport: nothing,
	onTake: () => Promise.resolve(null),
	pending: [],
};

const HOUR = 3_600_000;

/** As a player sees it right after getting it, with its whole time limit. */
const cardOf = (
	preview: DailyContractPreview,
	hours: number | null | undefined,
	nowMs: number
): HubContract => ({
	...BLANK,
	deadline: hours ? new Date(nowMs + hours * HOUR).toISOString() : null,
	hard: preview.hard,
	id: "preview",
	kind: "quest",
	...(preview.rarity && { rarity: preview.rarity }),
	rewards: preview.rewards,
	startedAt: new Date(nowMs).toISOString(),
	tasks: [
		{
			goal: preview.goal,
			id: "preview",
			label: preview.description.trim() || null,
			progress: 0,
			rule: preview.rule,
		},
	],
});

/** The reward with a battle pass, when it is another one. */
function PassReward({ preview }: { preview: DailyContractPreview }) {
	const { rewards, rewardsWithPass } = preview;
	if (JSON.stringify(rewards) === JSON.stringify(rewardsWithPass)) {
		return null;
	}
	return (
		<div className="space-y-1.5">
			<p className="text-muted-foreground text-xs">
				Players with an open battle pass get:
			</p>
			<RewardRow label="Rewards with a battle pass" rewards={rewardsWithPass} />
		</div>
	);
}

export function DailyCardPreview({
	body,
	problem,
}: {
	body: DailyContractBody;
	/** What is still wrong with it, or null: then there is no card to ask for. */
	problem: string | null;
}) {
	const [nowMs] = useState(() => Date.now());
	const text = useDebouncedValue(JSON.stringify(body), 400);
	const { data, error } = useQuery({
		enabled: problem === null,
		placeholderData: keepPreviousData,
		queryFn: () =>
			api.post<DailyContractPreview>(
				`${DAILY_ADMIN}/preview`,
				JSON.parse(text)
			),
		queryKey: ["progression", "daily-preview", text],
		retry: false,
	});
	const wrong = problem ?? (error ? errorMessage(error) : null);
	return (
		<section aria-label="Card preview" className="space-y-3">
			<h3 className="font-semibold text-sm">What players see</h3>
			{wrong ? (
				<p
					className="rounded-lg bg-warning/10 p-3 text-sm text-warning"
					role="status"
				>
					{wrong}
				</p>
			) : null}
			{data ? (
				<div className={cn("space-y-3", wrong && "opacity-50")}>
					<ContractCard
						actions={NO_ACTIONS}
						contract={cardOf(data, body.timeLimitHours, nowMs)}
						nowMs={nowMs}
						viewer={null}
					/>
					<PassReward preview={data} />
				</div>
			) : null}
		</section>
	);
}

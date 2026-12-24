"use client";

import { useMemo } from "react";

import { ChallengeContractButton } from "@/components/servers/challenge-now/challenge-button";
import { useChallengeTargets } from "@/components/servers/challenge-now/use-challenge";

import { challengeStep, stepContract } from "../challenge-place";
import type { Campaign } from "./campaign-model";

/**
 * "Challenge now" in a campaign's head (#1955), for its first open step that
 * one of our servers can run, with that step's name. Nothing without one.
 */
export function CampaignChallenge({ campaign }: { campaign: Campaign }) {
	const { data: targets } = useChallengeTargets();
	const step = useMemo(
		() => challengeStep(campaign, targets),
		[campaign, targets]
	);
	if (!step) {
		return null;
	}
	const title = step.challenge.name ?? campaign.set.name;
	return (
		<div className="flex flex-col gap-x-3 gap-y-1.5 sm:flex-row sm:items-center">
			<ChallengeContractButton
				className="w-full sm:w-auto"
				contract={stepContract(campaign.set, step)}
				title={title}
			/>
			<p className="min-w-0 text-muted-foreground text-sm">{title}</p>
		</div>
	);
}

import {
	COMMUNITY_REWARD_TIERS,
	communityGoalText,
	communityPlacesText,
	communityRewardText,
	communityRewardTier,
	multiplyCommunityReward,
} from "@hype/contracts/community-rewards";
import { cn } from "@hype/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useId } from "react";

import { CurrencyText } from "@/components/core/currency-amount";
import { CommunityRewardTiles, type RewardArt } from "./community-reward-tiles";
import "@/community.css";

/** "Rewards are x1.5 this week, ..." or nothing in a week that pays x1 (#148). */
function multiplierNote(multiplier: number): string {
	if (multiplier === 1) {
		return "";
	}
	const note = ` Rewards are x${multiplier} this week, already counted in here.`;
	return Number.isInteger(multiplier)
		? note
		: `${note} Half a chest is paid as one chest a tier lower.`;
}

/**
 * What each place of the community week earns (#1406), from the table the
 * payout uses, in pictures and words, with the viewer's own tier marked. In a
 * week from before the places it says when they start.
 */
export function CommunityTiers({
	art,
	byPlace,
	multiplier,
	rank,
}: {
	art: RewardArt;
	byPlace: boolean;
	/** The week's reward multiplier (#148). */
	multiplier: number;
	/** The viewer's place now; null without points or signed out. */
	rank: number | null;
}) {
	const titleId = useId();
	const mine = byPlace && rank !== null ? communityRewardTier(rank) : null;
	const tiers = COMMUNITY_REWARD_TIERS.map((tier) => ({
		reward: multiplyCommunityReward(tier, multiplier),
		tier,
	}));
	return (
		<section aria-labelledby={titleId} className="cg-card">
			<h3 className="font-bold text-base" id={titleId}>
				Rewards by place
			</h3>
			<p className="mt-1 text-muted-foreground text-sm">
				{byPlace
					? `The goal has to be met. Everyone who helped gets ${communityGoalText(multiplier)} right then, and the rest of their place's reward when the week ends. Tied players share the place and its reward.${multiplierNote(multiplier)}`
					: `These start with the next week. This week, everyone who helps gets ${communityGoalText(multiplier)} when the goal is met.`}
			</p>
			<ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
				{tiers.map(({ reward, tier }) => (
					<li
						className={cn(
							"min-w-0 space-y-2 rounded-xl p-3 text-sm",
							tier === mine ? "bg-brand/20" : "bg-tint"
						)}
						key={tier.from}
					>
						<div className="flex flex-wrap items-center justify-between gap-x-3">
							<p className="text-muted-foreground tabular-nums">
								{communityPlacesText(tier)}
							</p>
							{tier === mine ? (
								<p className="inline-flex items-center gap-1 font-semibold text-emerald-700 text-xs dark:text-emerald-400">
									<CheckIcon aria-hidden="true" className="size-3" />
									Your place now
								</p>
							) : null}
						</div>
						<CommunityRewardTiles art={art} reward={reward} />
						<p className="font-semibold tabular-nums">
							<CurrencyText>{communityRewardText(reward)}</CurrencyText>
						</p>
					</li>
				))}
			</ul>
		</section>
	);
}

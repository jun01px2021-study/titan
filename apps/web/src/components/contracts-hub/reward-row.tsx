"use client";

import { cn } from "@hype/ui/lib/utils";
import { PlusCrest } from "@/components/commerce/plus-crest";
import { CurrencyAmount } from "@/components/core/currency-amount";
import type { Currency } from "@/components/core/currency-icon";
import { fromBasic } from "@/components/items/preview/preview-from";
import { RewardItem } from "@/components/items/reward-item";

import { rewardText } from "./hub-words";
import type { HubReward } from "./types";

const ICONS: Partial<Record<HubReward["kind"], Currency>> = {
	battlepassXp: "battlepass-xp",
	credits: "credits",
	gems: "gems",
	luckycoins: "luckycoins",
	xp: "xp",
};

const CHIP =
	"inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-md bg-tint py-1 pr-2 pl-1.5 font-semibold text-xs tabular-nums";

function RewardChip({ reward }: { reward: HubReward }) {
	const currency = ICONS[reward.kind];
	if (currency) {
		return (
			<li className={CHIP}>
				<CurrencyAmount
					amount={reward.amount}
					currency={currency}
					iconClassName="size-4"
				/>
			</li>
		);
	}
	if (reward.item) {
		return (
			<li className={CHIP}>
				<RewardItem
					item={{ ...fromBasic(reward.item), count: reward.amount }}
					label={rewardText(reward)}
					wrap
				/>
			</li>
		);
	}
	return (
		<li className={CHIP}>
			{reward.kind === "plus" ? (
				<PlusCrest className="size-4" size={16} tier="gold" />
			) : null}
			{rewardText(reward)}
		</li>
	);
}

/** What a contract pays, as a row of chips: currency art or item art + text. */
export function RewardRow({
	rewards,
	label = "Rewards",
	className,
}: {
	rewards: HubReward[];
	label?: string;
	className?: string;
}) {
	if (rewards.length === 0) {
		return null;
	}
	return (
		<ul aria-label={label} className={cn("flex flex-wrap gap-1.5", className)}>
			{rewards.map((reward) => (
				<RewardChip key={rewardText(reward)} reward={reward} />
			))}
		</ul>
	);
}

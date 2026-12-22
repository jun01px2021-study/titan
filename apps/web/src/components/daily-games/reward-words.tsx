import { plainText } from "@hype/contracts/colour-codes";
import type { ReactNode } from "react";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { formatNumber } from "@/lib/format";

import type { Reward } from "./types";

function rewardPart(reward: Reward): ReactNode {
	switch (reward.kind) {
		case "gems":
			return <CurrencyAmount amount={reward.amount} currency="gems" />;
		case "xp":
			return `${formatNumber(reward.amount)} XP`;
		default:
			return plainText(reward.item.name);
	}
}

/** A payout in one line, gems as icon and number: `describeRewards` to look at. */
export function RewardWords({ rewards }: { rewards: readonly Reward[] }) {
	return rewards.map(rewardPart).reduce<ReactNode>(
		(line, part) =>
			line === null ? (
				part
			) : (
				<>
					{line}, {part}
				</>
			),
		null
	);
}

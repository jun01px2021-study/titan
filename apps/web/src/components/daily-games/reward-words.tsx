import { plainText } from "@hype/contracts/colour-codes";
import type { Reward } from "@hype/contracts/daily-games/types";
import type { ReactNode } from "react";

import { CurrencyAmount } from "@/components/core/currency-amount";

function rewardPart(reward: Reward): ReactNode {
	switch (reward.kind) {
		case "gems":
		case "xp":
			return <CurrencyAmount amount={reward.amount} currency={reward.kind} />;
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

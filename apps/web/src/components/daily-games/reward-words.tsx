import { plainText } from "@hype/contracts/colour-codes";
import type { ReactNode } from "react";

import { CurrencyAmount } from "@/components/core/currency-amount";

import type { Reward } from "./types";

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

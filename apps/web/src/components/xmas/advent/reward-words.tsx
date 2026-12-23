import type { AdventRewardView } from "@hype/contracts/advent";

import { CurrencyAmount } from "@/components/core/currency-amount";

import { rewardText } from "./copy";

/** What a reward part is called: a currency as icon and number, the rest by name. */
export function RewardWords({ part }: { part: AdventRewardView }) {
	switch (part.kind) {
		case "credits":
		case "gems":
		case "luckycoins":
			return <CurrencyAmount amount={part.amount} currency={part.kind} />;
		default:
			return rewardText(part);
	}
}

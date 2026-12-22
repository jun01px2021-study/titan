import {
	chestText,
	type SeasonRewardTier,
} from "@hype/contracts/season-rewards";
import type { ReactNode } from "react";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { formatNumberFull } from "@/lib/format";

/** `seasonRewardText` to look at: gems and credits as icon and number. */
export function SeasonRewardWords({
	reward,
}: {
	reward: Pick<SeasonRewardTier, "chests" | "creditsCents" | "gems" | "xp">;
}): ReactNode {
	const parts: ReactNode[] = [];
	if (reward.gems > 0) {
		parts.push(<CurrencyAmount amount={reward.gems} currency="gems" />);
	}
	if (reward.creditsCents > 0) {
		parts.push(
			<CurrencyAmount amount={reward.creditsCents} currency="credits" />
		);
	}
	if (reward.xp > 0) {
		parts.push(`${formatNumberFull(reward.xp)} XP`);
	}
	if (reward.chests.count > 0) {
		parts.push(chestText(reward.chests));
	}
	return parts.reduce<ReactNode>(
		(line, part, i) =>
			i === 0 ? (
				part
			) : (
				<>
					{line}
					{i === parts.length - 1 ? " and " : ", "}
					{part}
				</>
			),
		null
	);
}

import {
	CurrencyAmount,
	CurrencyText,
} from "@/components/core/currency-amount";

import type { RewardView } from "../types";
import { rewardWords } from "./campaign-model";

/** The catalog item that stands for credits; its quantity is in dollars. */
const CREDITS_ITEM = 2301;

/**
 * A campaign reward's words, with gems, XP and credits as their icon and
 * number. The label says "250 Credits" for $250, so credits are read from
 * the quantity.
 */
export function RewardAmount({ reward }: { reward: RewardView }) {
	return reward.legacyItemId === CREDITS_ITEM ? (
		<CurrencyAmount amount={reward.quantity * 100} currency="credits" />
	) : (
		<CurrencyText>{rewardWords(reward)}</CurrencyText>
	);
}

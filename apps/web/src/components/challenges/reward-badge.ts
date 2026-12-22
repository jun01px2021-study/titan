import { compactNumber } from "@hype/contracts/number-format";

/**
 * How many a reward gives, for the corner of its picture: "x200", "x10K".
 * Null for a single item. Gems, XP and Credits are items too, with the amount
 * as their quantity.
 */
export const rewardBadge = (quantity: number): string | null =>
	quantity > 1 ? `x${compactNumber(quantity)}` : null;

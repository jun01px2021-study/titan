// The XP perk of a worn pet (#1608), as one more boost of the reward kernel.
import type { XpBoostInput } from "../core/rewards";
import { UNBOOSTED_REASONS } from "./boosts";
import { petTenths } from "./pet-perks";

/** Multiplier of an XP grant; 1 for the reasons no boost raises. */
export async function petXpBoost(input: XpBoostInput): Promise<number> {
	if (UNBOOSTED_REASONS.has(input.reason)) {
		return 1;
	}
	return 1 + (await petTenths(input.ctx, input.userId, "xp")) / 1000;
}

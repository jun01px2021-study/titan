// The reward multiplier of a community week (#148). Rolled once, by the run of
// the refresh job that creates the week (./community.ts), and read from the
// week after that.
import { COMMUNITY_MULTIPLIER_STEP } from "@hype/contracts/community-rewards";
import type { ContractsSettings } from "@hype/contracts/contracts-hub-staff";
import { randomInt } from "@hype/db/lib/fair";

/** Every step of the range, both ends included, is as likely as the others. */
export function rollCommunityMultiplier({
	communityMultiplierMax: max,
	communityMultiplierMin: min,
}: Pick<
	ContractsSettings,
	"communityMultiplierMax" | "communityMultiplierMin"
>): number {
	const steps = Math.max(
		0,
		Math.floor((max - min) / COMMUNITY_MULTIPLIER_STEP)
	);
	return min + randomInt(0, steps + 1) * COMMUNITY_MULTIPLIER_STEP;
}

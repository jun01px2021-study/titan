import {
	type RewardAllowance,
	rewardLimitWords,
} from "@hype/contracts/challenge-reward-limit";

/**
 * "3 of 3 rewards today, more in 4 h" above the campaigns (#219). Nothing
 * while staff set no limit.
 */
export function RewardLimitNote({
	allowance,
	nowMs,
}: {
	allowance: RewardAllowance | undefined;
	nowMs: number;
}) {
	const words = rewardLimitWords(allowance, nowMs);
	if (!words) {
		return null;
	}
	return (
		<p className="rounded-lg bg-tint px-3 py-2 text-sm">
			<span className="font-medium">{words.text}</span>
			{words.full ? (
				<span className="block text-muted-foreground">
					A contract you finish before then counts as done, but pays no reward.
				</span>
			) : null}
		</p>
	);
}

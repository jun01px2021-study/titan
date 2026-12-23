// The reward items of a contract: each with its picture and its name
// ("2 Rare Party Hats"), as the game prints them.
import type { RewardView } from "@hype/contracts/challenges";
import { cn } from "@hype/ui/lib/utils";

import { fromBasic } from "@/components/items/preview/preview-from";
import { RewardItem } from "@/components/items/reward-item";

export function RewardChips({
	className,
	rewards,
}: {
	className?: string;
	rewards: readonly RewardView[];
}) {
	return rewards.length > 0 ? (
		<ul
			aria-label="Reward items"
			className={cn("flex flex-wrap gap-x-3 gap-y-1.5", className)}
		>
			{rewards.map((r) => (
				<li className="flex min-w-0 text-sm" key={r.itemId}>
					<RewardItem
						item={{
							...fromBasic(r),
							count: r.quantity,
							description: r.description,
						}}
						label={r.label}
						size={32}
					/>
				</li>
			))}
		</ul>
	) : null;
}

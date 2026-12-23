import type { NotificationReward } from "@hype/contracts/core";
import { cn } from "@hype/ui/lib/utils";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { shownItem } from "@/components/items/preview/preview-from";
import { RewardItem } from "@/components/items/reward-item";

const CHIP =
	"inline-flex h-8 min-w-0 max-w-full items-center rounded-lg bg-muted px-2 font-medium text-foreground text-xs";

function Reward({ reward }: { reward: NotificationReward }) {
	if (reward.currency && reward.amount !== null) {
		return (
			<span className={CHIP}>
				<CurrencyAmount amount={reward.amount} currency={reward.currency} />
			</span>
		);
	}
	return (
		// Above the row's own link, so the item opens its card.
		<span className={cn(CHIP, "pointer-events-auto relative z-10 pl-1")}>
			<RewardItem item={shownItem(reward)} size={24} />
		</span>
	);
}

/**
 * What a notification paid, best first: credits and gems with their icon,
 * items with their picture and preview card (#1779).
 */
export function NotificationRewards({
	rewards,
}: {
	rewards: readonly NotificationReward[];
}) {
	return (
		<span className="mt-2 flex flex-wrap gap-1.5">
			{rewards.map((reward, index) => (
				<Reward
					// Two of the same item are two rewards, and the list never changes.
					// biome-ignore lint/suspicious/noArrayIndexKey: a stored, fixed list
					key={index}
					reward={reward}
				/>
			))}
		</span>
	);
}

import { Skeleton } from "@hype/ui/components/skeleton";
import { CurrencyText } from "@/components/core/currency-amount";
import { QueryError } from "@/components/site/query-state";
import { formatNumber } from "@/lib/format";

import type { useEventFee } from "./use-event-fee";

/** What a new event costs, what the player has, and when the gems come back. */
export function EventFeeNotice({
	fee: { balance, paid, query },
}: {
	fee: ReturnType<typeof useEventFee>;
}) {
	if (!paid) {
		return null;
	}
	if (query.isPending) {
		return <Skeleton className="h-28 rounded-2xl" />;
	}
	if (!query.data) {
		return (
			<QueryError
				className="bg-card"
				error={query.error}
				onRetry={query.refetch}
				title="Couldn't load the price of an event"
			/>
		);
	}
	const { gems } = query.data;
	if (gems === 0) {
		return null;
	}
	const short = gems - balance;
	return (
		<div className="space-y-1 rounded-2xl bg-card p-4 text-sm">
			<p className="font-semibold text-base">
				<CurrencyText>{`Creating this event costs ${formatNumber(gems)} gems`}</CurrencyText>
			</p>
			{short > 0 ? (
				<p className="font-medium text-destructive">
					<CurrencyText>{`You have ${formatNumber(balance)} gems. You need ${formatNumber(short)} more gems to create it.`}</CurrencyText>
				</p>
			) : (
				<p>
					<CurrencyText>{`You have ${formatNumber(balance)} gems.`}</CurrencyText>
				</p>
			)}
			<p className="text-muted-foreground">
				If staff reject it, you get all your gems back. If you delete it
				yourself, you don't.
			</p>
		</div>
	);
}

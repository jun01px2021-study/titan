import {
	BALANCE_PASS_SHARE,
	BALANCE_VOTES_MIN,
} from "@hype/contracts/balance/suggestions";
import { cn } from "@hype/ui/lib/utils";
import { ThumbsDownIcon, ThumbsUpIcon } from "lucide-react";

import { formatNumber } from "@/lib/format";

import { voteLine } from "./vote-words";

/** The votes for and against as one bar, with the mark a vote must reach. */
export function VoteSplit({
	closed = false,
	downvotes,
	upvotes,
}: {
	/** The vote is over. */
	closed?: boolean;
	downvotes: number;
	upvotes: number;
}) {
	const votes = upvotes + downvotes;
	const share = votes === 0 ? 0 : (upvotes * 100) / votes;
	return (
		<div className="grid gap-1.5 text-sm">
			<div className="flex justify-between gap-3 font-medium tabular-nums">
				<span className="flex items-center gap-1.5">
					<ThumbsUpIcon aria-hidden className="size-4 text-success" />
					{formatNumber(upvotes)} for
				</span>
				<span className="flex items-center gap-1.5">
					{formatNumber(downvotes)} against
					<ThumbsDownIcon aria-hidden className="size-4 text-destructive" />
				</span>
			</div>
			<div aria-hidden className="relative">
				<div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-tint-strong">
					{votes > 0 ? (
						<>
							<span
								className="h-full bg-success transition-[width] duration-300 motion-reduce:transition-none"
								style={{ width: `${share}%` }}
							/>
							<span className="h-full flex-1 bg-destructive" />
						</>
					) : null}
				</div>
				<span
					className={cn(
						"absolute -inset-y-1 w-0.5 rounded-full bg-foreground",
						votes < BALANCE_VOTES_MIN && "opacity-60"
					)}
					style={{ left: `${BALANCE_PASS_SHARE}%` }}
				/>
			</div>
			<p className="text-muted-foreground text-xs">
				{voteLine(upvotes, downvotes, closed)}
			</p>
		</div>
	);
}

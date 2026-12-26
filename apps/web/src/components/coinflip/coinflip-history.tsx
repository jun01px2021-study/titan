"use client";

import { CheckIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { CursorList, useCursorList } from "@/components/casino/cursor-list";
import { RelativeTime } from "@/components/site/relative-time";
import { CommentCount } from "@/components/social/comment-count";

import { PlayerChip, SideDot } from "./bits";
import { HistoryRow } from "./history-row";
import { StakeAmount } from "./stake-amount";
import type { CoinflipSummary, CursorPage } from "./types";

/** Ended coinflips (legacy load_coinflips_history.php), cursor-paginated. */
export function CoinflipHistory({
	initial,
}: {
	initial: CursorPage<CoinflipSummary> | null;
}) {
	const list = useCursorList<CoinflipSummary>({
		initial,
		path: "/api/coinflip/coinflips/history",
		queryKey: ["coinflip", "history"],
	});
	return (
		<CursorList
			emptyDescription="Closed flips will show up here."
			emptyTitle="No finished coinflips"
			errorTitle="Couldn't load the coinflip history"
			list={list}
		>
			{(items) => (
				<ul className="@container divide-y rounded-lg bg-tint">
					{items.map((cf) => (
						<li key={cf.id}>
							<HistoryRow
								amount={
									<StakeAmount
										cents={cf.total}
										className="font-sans"
										coins={cf.coins * 2}
									/>
								}
								hash={cf.hash}
								hashHref={`/arcade/coinflips/fair?hash=${cf.hash}` as Route}
								name={
									<>
										<CheckIcon className="size-4 shrink-0 text-success" />
										<Link
											className="truncate font-medium hover:underline"
											href={`/arcade/coinflips/${cf.number}` as Route}
										>
											Coinflip #{cf.number}
										</Link>
										<CommentCount value={cf.commentCount} />
									</>
								}
								time={cf.endedAt ? <RelativeTime date={cf.endedAt} /> : null}
								winner={
									<>
										{cf.winningSide ? <SideDot side={cf.winningSide} /> : null}
										<PlayerChip player={cf.winner} />
									</>
								}
							/>
						</li>
					))}
				</ul>
			)}
		</CursorList>
	);
}

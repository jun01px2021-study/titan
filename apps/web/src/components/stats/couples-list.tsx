"use client";

import type { Couple, CouplesResponse } from "@hype/contracts/chat";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import { HeartIcon } from "lucide-react";

import {
	AuthorAvatar,
	AuthorName,
	LevelPill,
	RoleBadge,
} from "@/components/chat/author";
import { Num } from "@/components/core/num";
import { InfiniteEnd } from "@/components/site/infinite-list";
import { useEndless } from "@/components/site/use-endless";
import { PlayerMarks } from "@/components/social/player-marks";
import { togetherLabel } from "@/components/stats/format";
import { COUPLES_HREF } from "@/config/leaderboard-pages";
import { timeAgo } from "@/lib/format";
import { listHref } from "@/lib/search-query";

function CouplesTable({ items }: { items: Couple[] }) {
	return (
		<div className="overflow-x-auto rounded-lg bg-card">
			<Table className="text-[13px]">
				<caption className="sr-only">Couple leaderboard</caption>
				<TableHeader>
					<TableRow className="hover:bg-transparent">
						<TableHead className="w-8 text-right">#</TableHead>
						<TableHead>Couple</TableHead>
						<TableHead className="text-right">Score</TableHead>
						<TableHead
							className="hidden text-right md:table-cell"
							title="Time both partners played on the same server"
						>
							Together
						</TableHead>
						<TableHead className="hidden text-right sm:table-cell">
							Since
						</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{items.map((couple) => {
						const [a, b] = couple.partners;
						return (
							<TableRow key={couple.id}>
								<TableCell className="text-right text-muted-foreground tabular-nums">
									<Num value={couple.rank} />
								</TableCell>
								<TableCell>
									<div className="flex items-center gap-3">
										<div className="flex shrink-0 items-center gap-1.5">
											<AuthorAvatar author={a} />
											<HeartIcon
												aria-hidden
												className="size-3.5 fill-current text-brand"
											/>
											<AuthorAvatar author={b} />
										</div>
										<span className="flex min-w-0 flex-wrap items-center gap-x-1.5">
											<AuthorName author={a} />
											<RoleBadge badge={a.badge} />
											<LevelPill author={a} />
											<PlayerMarks player={a} />
											<span className="text-muted-foreground">&</span>
											<AuthorName author={b} />
											<RoleBadge badge={b.badge} />
											<LevelPill author={b} />
											<PlayerMarks player={b} />
										</span>
									</div>
								</TableCell>
								<TableCell className="text-right tabular-nums">
									<Num value={couple.score} />
								</TableCell>
								<TableCell className="hidden whitespace-nowrap text-right text-muted-foreground tabular-nums md:table-cell">
									{togetherLabel(couple.seconds)}
								</TableCell>
								<TableCell className="hidden whitespace-nowrap text-right sm:table-cell">
									<time
										className="text-muted-foreground"
										dateTime={couple.since}
										title={new Date(couple.since).toUTCString()}
									>
										{timeAgo(couple.since)}
									</time>
								</TableCell>
							</TableRow>
						);
					})}
				</TableBody>
			</Table>
		</div>
	);
}

/**
 * The couples of the board (#873): the server renders the first page, the next
 * ones load as the end of the list nears the screen.
 */
export function CouplesList({
	first,
	limit,
	view,
}: {
	first: CouplesResponse;
	limit: number;
	/** Search and order, as in the address. */
	view: { q: string | undefined; sort: string | undefined };
}) {
	const { items, lastPage, list } = useEndless<Couple, CouplesResponse>({
		first,
		key: (couple) => couple.id,
		path: "/api/chat/couples",
		query: { ...view, limit },
		queryKey: ["chat", "couples"],
	});
	const next =
		lastPage && lastPage.page < lastPage.pages
			? listHref(COUPLES_HREF, { ...view, page: lastPage.page + 1 })
			: undefined;
	return (
		<>
			<CouplesTable items={items} />
			<InfiniteEnd
				count={items.length}
				nextHref={next}
				noun="couples"
				query={list}
				skeletonClassName="h-12 rounded-lg"
			/>
		</>
	);
}

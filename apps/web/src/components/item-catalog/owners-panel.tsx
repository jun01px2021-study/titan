"use client";

import { CATALOG_OWNERS_PAGE } from "@hype/contracts/item-catalog";
import type {
	CatalogDetail,
	CatalogOwners,
} from "@hype/contracts/item-catalog-schemas";
import { Button } from "@hype/ui/components/button";
import { Skeleton } from "@hype/ui/components/skeleton";
import { useInfiniteQuery } from "@tanstack/react-query";

import { HistoryPlayerChip } from "@/components/items/history/history-parts";
import {
	InfiniteEnd,
	nextPageParam,
	uniqueItems,
} from "@/components/site/infinite-list";
import { useIsSample } from "@/components/site/skullet";
import { api } from "@/lib/api-client";
import { countLabel } from "@/lib/format";

import { PANEL, PANEL_TITLE } from "./panel";

const ROW = "flex h-10 min-w-0 items-center gap-3 text-sm";
/**
 * Two columns read across, so more rows never move the ones above. They
 * follow the width of the panel, not of the screen: beside the open menu of a
 * tablet two columns leave no room for the names.
 */
const LIST = "grid gap-x-8 @2xl:grid-cols-2";
const LOADING_ROWS = ["a", "b", "c", "d", "e", "f"];

function LoadingRows({ rows }: { rows: number }) {
	return (
		<ul aria-busy="true" className={LIST}>
			{LOADING_ROWS.slice(0, rows).map((key) => (
				<li className={ROW} key={key}>
					<Skeleton className="h-4 w-6" />
					<Skeleton className="size-5 rounded-full" />
					<Skeleton className="h-4 w-32" />
					<Skeleton className="ml-auto h-4 w-14" />
				</li>
			))}
		</ul>
	);
}

function OwnerRows({ rows }: { rows: CatalogOwners["items"] }) {
	return (
		<ol className={LIST}>
			{rows.map((row, index) => (
				<li className={ROW} key={row.player.steamId}>
					<span className="w-8 shrink-0 text-muted-foreground tabular-nums">
						{index + 1}
					</span>
					<span className="min-w-0 flex-1">
						<HistoryPlayerChip player={row.player} />
					</span>
					<span className="shrink-0 font-medium tabular-nums">
						{countLabel(row.copies, "copy", "copies")}
					</span>
				</li>
			))}
		</ol>
	);
}

/** What stands under the list: private owners, or nobody at all. */
function ownersNote(owners: number, named: number): string | null {
	if (owners === 0) {
		return "Nobody owns this item yet.";
	}
	if (named === 0) {
		return "Everyone who owns it keeps their inventory private.";
	}
	if (owners > named) {
		return "The totals also count players with a private inventory. They are not named.";
	}
	return null;
}

/**
 * Who owns the item and how many each holds, most first. The list scrolls in
 * its own box and keeps loading (#873), so what stands below it on the page
 * stays in reach. Players with a private inventory are in the totals only.
 */
export function OwnersPanel({
	circulation,
	itemId,
}: {
	circulation: CatalogDetail["circulation"];
	itemId: string;
}) {
	const sample = useIsSample();
	const query = useInfiniteQuery({
		enabled: !sample,
		getNextPageParam: (last: CatalogOwners) => nextPageParam(last),
		initialPageParam: 1,
		queryFn: ({ pageParam }) =>
			api.get<CatalogOwners>(
				`/api/items/catalog/${encodeURIComponent(itemId)}/owners`,
				{ limit: CATALOG_OWNERS_PAGE, page: pageParam }
			),
		queryKey: ["item-catalog", "owners", itemId],
		staleTime: 60_000,
	});
	const data = query.data?.pages[0];
	const rows = uniqueItems(
		query.data?.pages,
		(row) => row.player.steamId ?? row.player.name
	);
	const { copies, owners } = data ?? circulation;
	const note = data ? ownersNote(data.owners, data.total) : null;
	const failed = query.isError && !data;
	return (
		<section aria-labelledby="item-owners" className={PANEL}>
			<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
				<h2 className={PANEL_TITLE} id="item-owners">
					Owners
				</h2>
				<p className="text-muted-foreground text-sm tabular-nums">
					{countLabel(owners, "player", "players")},{" "}
					{countLabel(copies, "copy", "copies")}
				</p>
			</div>
			<div className="@container mt-3 space-y-3">
				{failed ? (
					<div className="flex items-center justify-between gap-3 text-sm">
						<p>The owners could not be loaded.</p>
						<Button onClick={() => query.refetch()} size="sm" variant="outline">
							Try again
						</Button>
					</div>
				) : null}
				{data ? (
					<div className="max-h-96 overflow-y-auto">
						<OwnerRows rows={rows} />
						{data.pages > 1 ? (
							<InfiniteEnd
								className="mt-2"
								count={rows.length}
								inPanel
								noun="owners"
								query={query}
								skeletonClassName="h-10"
							/>
						) : null}
					</div>
				) : null}
				{data || failed ? null : <LoadingRows rows={circulation.owners} />}
				{note ? <p className="text-muted-foreground text-sm">{note}</p> : null}
			</div>
		</section>
	);
}

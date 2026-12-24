"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { findFlairItem } from "@hype/contracts/flair-catalog";
import type {
	MileageEntries,
	MileageEntryView,
} from "@hype/contracts/mileage-api";
import { Skeleton } from "@hype/ui/components/skeleton";
import { cn } from "@hype/ui/lib/utils";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
	CakeIcon,
	CalendarCheckIcon,
	type LucideIcon,
	ShirtIcon,
} from "lucide-react";

import {
	InfiniteEnd,
	nextPageParam,
	uniqueItems,
} from "@/components/site/infinite-list";
import { QueryError } from "@/components/site/query-state";
import { RelativeTime } from "@/components/site/relative-time";
import { SectionTitle } from "@/components/site/section-title";
import { api } from "@/lib/api-client";
import { countLabel, formatDayUtc, formatNumberFull } from "@/lib/format";

import { MILEAGE_KEY } from "./use-mileage";

const PAGE_SIZE = 20;

const ICONS: Record<MileageEntryView["kind"], LucideIcon> = {
	anniversary: CakeIcon,
	day: CalendarCheckIcon,
	reward: ShirtIcon,
};

/** What an entry was for, in plain words. */
function entryText({ day, itemId, kind, years }: MileageEntryView): string {
	if (kind === "reward") {
		const name = itemId ? findFlairItem(itemId)?.name : undefined;
		return `Claimed ${name ? plainText(name) : "a look"}`;
	}
	return kind === "anniversary"
		? `${countLabel(years ?? 0, "year")} with Titan`
		: `Played on ${formatDayUtc(day)}`;
}

function EntryRow({ entry }: { entry: MileageEntryView }) {
	const Icon = ICONS[entry.kind];
	const gain = entry.delta > 0;
	return (
		<li className="flex items-center gap-3 rounded-lg px-2.5 py-2 hover:bg-tint">
			<Icon
				aria-hidden="true"
				className="size-5 shrink-0 text-muted-foreground"
			/>
			<div className="min-w-0 flex-1">
				<p className="truncate font-medium text-sm">{entryText(entry)}</p>
				<p className="text-muted-foreground text-xs">
					<RelativeTime date={entry.createdAt} withTitle />
				</p>
			</div>
			<div className="shrink-0 text-right tabular-nums">
				<p className={cn("font-medium text-sm", gain && "text-success")}>
					{gain ? "+" : "-"}
					{formatNumberFull(Math.abs(entry.delta))}
				</p>
				<p className="text-muted-foreground text-xs">
					{formatNumberFull(entry.balanceAfter)} after
				</p>
			</div>
		</li>
	);
}

/** Every change of the balance, newest first. */
export function MileageHistory() {
	const list = useInfiniteQuery({
		getNextPageParam: (last: MileageEntries) => nextPageParam(last),
		initialPageParam: "" as string | number,
		queryFn: ({ pageParam }) =>
			api.get<MileageEntries>("/api/mileage/entries", {
				cursor: pageParam || undefined,
				limit: PAGE_SIZE,
			}),
		queryKey: [...MILEAGE_KEY, "entries"],
	});
	const entries = uniqueItems(list.data?.pages, (entry) => entry.id);
	return (
		<section aria-labelledby="history-heading" className="space-y-3">
			<SectionTitle id="history-heading">History</SectionTitle>
			{list.isPending ? <Skeleton className="h-56 w-full rounded-xl" /> : null}
			{list.error && entries.length === 0 ? (
				<QueryError
					error={list.error}
					onRetry={() => list.refetch()}
					title="Couldn't load your Mileage history"
				/>
			) : null}
			{list.isSuccess && entries.length === 0 ? (
				<p className="rounded-xl bg-card px-4 py-6 text-muted-foreground text-sm">
					Nothing yet. The first day you play shows here.
				</p>
			) : null}
			{entries.length > 0 ? (
				<>
					<ul className="rounded-xl bg-card p-1.5">
						{entries.map((entry) => (
							<EntryRow entry={entry} key={entry.id} />
						))}
					</ul>
					<InfiniteEnd count={entries.length} noun="entries" query={list} />
				</>
			) : null}
		</section>
	);
}

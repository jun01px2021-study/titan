"use client";

// How well an item sells and how many exist, in short lines (#1631): on shop
// tiles, in the item window and on the item card. A count of nothing is no
// line at all.
import type { ItemNumbers } from "@hype/contracts/item-sales";
import { cn } from "@hype/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api-client";
import { countLabel, formatDayUtc, formatNumber } from "@/lib/format";

const NUMBERS_STALE_MS = 60_000;

/** "193 sold this week · 200 since Dec 13, 2026" and "12 exist · …". */
export function itemNumberLines({ circulation, sales }: ItemNumbers): string[] {
	const lines: string[] = [];
	if (sales.shop) {
		const { since, total, week } = sales.shop;
		const from = `since ${formatDayUtc(since)}`;
		lines.push(
			week > 0
				? `${formatNumber(week)} sold this week · ${formatNumber(total)} ${from}`
				: `${formatNumber(total)} sold ${from}`
		);
	}
	const { copies, owners } = circulation;
	if (copies > 0) {
		lines.push(
			`${formatNumber(copies)} ${copies === 1 ? "exists" : "exist"} · ${countLabel(owners, "player owns it", "players own it")}`
		);
	}
	return lines;
}

export function ItemNumberLines({
	numbers,
	className,
}: {
	numbers: ItemNumbers;
	className?: string;
}) {
	const lines = itemNumberLines(numbers);
	return lines.length > 0 ? (
		<div className={cn("space-y-0.5 tabular-nums", className)}>
			{lines.map((line) => (
				<p key={line}>{line}</p>
			))}
		</div>
	) : null;
}

/** Room for both lines, so the card keeps its height when they come (#1621). */
const CARD_LINES = "item-tip-extra grid min-h-[calc(2lh+2px)] content-center";

/** The lines on the item card, read when it opens; their place is kept. */
export function PreviewNumbers({ itemId }: { itemId: string }) {
	const { data, isPending } = useQuery({
		queryFn: () =>
			api.get<ItemNumbers>(
				`/api/items/catalog/${encodeURIComponent(itemId)}/numbers`
			),
		queryKey: ["items", "numbers", itemId],
		staleTime: NUMBERS_STALE_MS,
	});
	if (isPending) {
		return <div aria-hidden className={CARD_LINES} />;
	}
	return data ? (
		<ItemNumberLines className={CARD_LINES} numbers={data} />
	) : null;
}

/** "120 sold this week" on a shop tile; only items that sell well have it. */
export function SoldThisWeek({ sold }: { sold?: number }) {
	return sold ? (
		<span className="block text-muted-foreground text-xs tabular-nums">
			{formatNumber(sold)} sold this week
		</span>
	) : null;
}

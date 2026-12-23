"use client";

import { qualityColor } from "@hype/contracts/items";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import type { Route } from "next";
import Link from "next/link";
import { itemFacts, itemLabel } from "@/components/items/item-words";
import { formatNumber } from "@/lib/format";
import type { ItemCardProps } from "@/lib/item-slots";
import { headline } from "./announcement-kinds";
import { ItemLink } from "./post-items";
import type { SystemEvent } from "./types";

function Row({ item }: { item: ItemCardProps }) {
	return (
		<li className="flex items-center gap-3 py-1.5">
			<div className="w-14 shrink-0">
				<ItemLink item={item} quiet size={56} />
			</div>
			<div className="min-w-0 flex-1">
				<Link
					className="font-semibold text-[15px] hover:underline"
					href={item.href as Route}
					prefetch={false}
				>
					{itemLabel(item)}
				</Link>
				<p className="flex flex-wrap items-center gap-x-1.5 text-muted-foreground text-sm">
					<span
						aria-hidden="true"
						className="size-2 rounded-full"
						style={{ backgroundColor: qualityColor(item.quality) }}
					/>
					{itemFacts(item)}
				</p>
			</div>
		</li>
	);
}

/**
 * Every item a feed post is about (#1708), the best quality first: a dialog on
 * desktop, the bottom drawer on phones. Items the server did not send with the
 * post are a count that opens the post's own page.
 */
export function PostItemsDialog({
	event,
	onOpenChange,
	open,
}: {
	event: SystemEvent;
	onOpenChange: (open: boolean) => void;
	open: boolean;
}) {
	const { list, more } = event.items ?? { list: [], more: 0 };
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Items</DialogTitle>
					<DialogDescription>{headline(event.title)}</DialogDescription>
				</DialogHeader>
				<ul>
					{list.map((item, index) => (
						// Two copies of one item can open the same page.
						// biome-ignore lint/suspicious/noArrayIndexKey: the list never changes
						<Row item={item} key={`${index}:${item.href}`} />
					))}
				</ul>
				{more > 0 ? (
					<Link
						className="font-medium text-muted-foreground text-sm hover:text-foreground hover:underline"
						href={event.href as Route}
						prefetch={false}
					>
						And {formatNumber(more)} more
					</Link>
				) : null}
			</DialogContent>
		</Dialog>
	);
}

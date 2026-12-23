"use client";

import {
	itemImageUrl,
	normalizeQuality,
	qualityColor,
} from "@hype/contracts/items";
import { unusualLine, unusualName } from "@hype/contracts/unusual-effects";
import type { Route } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { type CSSProperties, Suspense } from "react";
import { useLazyDialogState } from "@/components/core/lazy-dialog";
import { UnusualMark } from "@/components/items/unusual-mark";
import { WearBar, wearText } from "@/components/items/weapon-wear";
import { formatNumber } from "@/lib/format";
import { shineRef } from "@/lib/item-shine";
import {
	type ItemCardProps,
	type ItemTileProps,
	itemSlots,
} from "@/lib/item-slots";
import { platform } from "@/lib/platform";
import type { SystemEvent } from "./types";

const PostItemsDialog = dynamic(
	() => import("./post-items-dialog").then((m) => m.PostItemsDialog),
	{ ssr: false }
);

const several = (item: ItemCardProps) => (item.count ?? 1) > 1;

/** "3x Fancy Hat", "Unusual Champion". */
export const itemLabel = (item: ItemCardProps) => {
	const name = unusualName(item.unusual, item.name);
	return several(item) ? `${item.count}x ${name}` : name;
};

/** "Rare, Unusual Effect: Sunbeams, Field-Tested, 200 of 400". */
export const itemFacts = ({ quality, unusual, wear }: ItemCardProps) =>
	[
		normalizeQuality(quality) ?? quality,
		unusual ? unusualLine(unusual) : "",
		wear ? wearText(wear) : "",
	]
		.filter(Boolean)
		.join(", ");

/**
 * The item frame (item-frame.css) without the site's item pictures: around
 * the plain picture in Titan Desktop, and empty while the site's tile loads.
 */
function PlainTile({
	item,
	picture,
	size,
}: {
	item: ItemCardProps;
	picture: boolean;
	size: number;
}) {
	const quality = normalizeQuality(item.quality) ?? "Common";
	const image = picture ? itemImageUrl(item.image) : null;
	return (
		<span
			className="item-frame relative flex aspect-square w-full items-center justify-center overflow-hidden p-[5%]"
			data-quality={quality.toLowerCase()}
			ref={shineRef(quality)}
			style={{ "--q": qualityColor(quality) } as CSSProperties}
			title={picture ? item.name : undefined}
		>
			{image ? (
				// biome-ignore lint/a11y/noNoninteractiveElementInteractions: onError is a load event, not a user interaction
				// biome-ignore lint/performance/noImgElement: static item art; the launcher has no image loader
				<img
					alt=""
					className="size-full object-contain"
					decoding="async"
					height={size}
					loading="lazy"
					onError={(event) => {
						event.currentTarget.hidden = true;
					}}
					referrerPolicy="no-referrer"
					src={image.startsWith("/") ? `${platform().origin()}${image}` : image}
					width={size}
				/>
			) : null}
			{several(item) ? (
				<span className="absolute top-0 right-0 rounded bg-background/90 px-0.5 text-[11px] text-foreground tabular-nums leading-tight">
					x{item.count}
				</span>
			) : null}
		</span>
	);
}

/** What the copy has of its own, over its picture. The link says it too. */
function TileMarks({ item }: { item: ItemCardProps }) {
	return (
		<>
			{item.unusual ? (
				<span aria-hidden="true" className="absolute top-[6%] left-[6%] flex">
					<UnusualMark unusual={item.unusual} />
				</span>
			) : null}
			{item.wear ? (
				<span
					aria-hidden="true"
					className="pointer-events-none absolute inset-x-[10%] bottom-[7%] text-white"
				>
					<WearBar className="bg-black/60" wear={item.wear} />
				</span>
			) : null}
		</>
	);
}

/**
 * An item of a feed post, as wide as its box: the site's own tile with its
 * preview, or the plain picture in Titan Desktop. `quiet` for a tile beside a
 * link that already names the item.
 */
export function ItemLink({
	item,
	quiet = false,
	size,
}: Pick<ItemTileProps, "size"> & { item: ItemCardProps; quiet?: boolean }) {
	const Tile = itemSlots()?.Tile;
	const words = [itemLabel(item), itemFacts(item)];
	return (
		<Link
			aria-hidden={quiet || undefined}
			aria-label={words.filter(Boolean).join(", ")}
			className="relative block"
			href={item.href as Route}
			prefetch={false}
			tabIndex={quiet ? -1 : undefined}
		>
			{Tile ? (
				<Suspense
					fallback={<PlainTile item={item} picture={false} size={size} />}
				>
					<Tile {...item} size={size} />
				</Suspense>
			) : (
				<PlainTile item={item} picture size={size} />
			)}
			<TileMarks item={item} />
		</Link>
	);
}

/** How many items a post is about besides the one it shows. */
export const moreItems = ({ items }: SystemEvent): number =>
	items
		? items.list.slice(1).reduce((sum, item) => sum + (item.count ?? 1), 0) +
			items.more
		: 0;

/** "+4 more" on a post's banner: opens the list of all its items. */
export function MoreItems({ event }: { event: SystemEvent }) {
	const { isOpen, mounted, setOpen } = useLazyDialogState();
	const more = moreItems(event);
	if (more === 0) {
		return null;
	}
	return (
		<>
			<button
				aria-expanded={isOpen}
				aria-haspopup="dialog"
				className="ann-more"
				onClick={() => setOpen(true)}
				type="button"
			>
				+{formatNumber(more)} more
				<span className="sr-only">: show all items</span>
			</button>
			{mounted ? (
				<PostItemsDialog event={event} onOpenChange={setOpen} open={isOpen} />
			) : null}
		</>
	);
}

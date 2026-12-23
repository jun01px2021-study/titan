"use client";

import type { BountyHead } from "@hype/contracts/bounty-head";
import { plainText } from "@hype/contracts/colour-codes";
import type { ItemWrapView } from "@hype/contracts/gift-wrap";
import type { ItemGiftView } from "@hype/contracts/item-origin";
import type { ItemPaint } from "@hype/contracts/item-paint";
import { type ItemStylesView, styledName } from "@hype/contracts/item-styles";
import {
	type UnusualEffectView,
	unusualLine,
} from "@hype/contracts/unusual-effects";
import type { WeaponWear } from "@hype/contracts/weapon-wear";
import { cn } from "@hype/ui/lib/utils";
import { BookCheckIcon, HeartIcon } from "lucide-react";
import type { ReactNode } from "react";
import { headLabel } from "@/components/bounty-heads/head-text";
import { PopIcon } from "@/components/core/micro/pop-icon";
import { GiftBadge } from "@/components/items/gift-badge";
import { giftLabel } from "@/components/items/gift-line";
import { ItemImg, itemFrame } from "@/components/items/item-image";
import { asPresent } from "@/components/items/present";
import type { ShownItem } from "@/components/items/preview/preview-data";
import { tagColours } from "@/components/items/preview/tag-colours";
import { UnusualMark } from "@/components/items/unusual-mark";
import { WearBar, wearText } from "@/components/items/weapon-wear";
import { LoadingPart, SKULLET_BLOCK } from "@/components/site/skullet";
import { drawnSpec } from "@/components/styles/style-look";
import { formatNumber } from "@/lib/format";

export interface TileItem {
	/** `name` with its colour codes, when it has any (#1534). */
	colouredName?: string;
	description?: string;
	/** Item function: text items draw their own text (effect-art.tsx). */
	function?: string | null;
	/** How this copy was given (#1053): draws the gift badge. */
	gift?: ItemGiftView | null;
	/** Whose head a Bounty Head copy is (#52): drawn as the head itself. */
	head?: BountyHead | null;
	image: string;
	/** The item is in your collection book (#1619): draws the book mark. */
	inBook?: boolean;
	/** Item definition id: the preview card reads what the tile lacks. */
	itemId?: string | null;
	level?: number | null;
	levelRange?: ShownItem["levelRange"];
	limited?: boolean;
	name: string;
	/** A painted name tag or title copy (#1357): drawn in its paint. */
	paint?: ItemPaint | null;
	quality: string;
	/** Serial of this copy: the preview card links to its history (#1402). */
	serial?: number | null;
	/** How its owner styled this copy (#1678): its level, still colours. */
	styles?: ItemStylesView | null;
	type?: string | null;
	typeExplanation?: string | null;
	/** Arrived since you last looked (#226): draws the "New" mark. */
	unseen?: boolean;
	/** The effect of an Unusual title (#1449): draws the Unusual mark. */
	unusual?: UnusualEffectView | null;
	/** Durability left of a weapon kept in MvM (#1599): draws the bar. */
	wear?: WeaponWear | null;
	/** A Gift Wrap present (#1351): shown as the present unless you wrapped it. */
	wrap?: ItemWrapView | null;
}

/** Item image with a placeholder when it is missing or fails to load. */
export function ItemImage({
	src,
	alt,
	className,
	priority,
	item,
	preview,
}: {
	src: string;
	alt: string;
	className?: string;
	/** First-row tile: eager, high-priority image (see ItemImg). */
	priority?: boolean;
	/** The item behind the picture: opens its preview card (see ItemImg). */
	preview: ShownItem | false | null;
	/**
	 * Type and function: text items draw their own text (effect-art.tsx), a
	 * painted name tag or title its paint (#1357), a Bounty Head the head,
	 * a name tag of several colours each of them (#1534).
	 */
	item?: {
		colouredName?: string;
		function?: string | null;
		head?: BountyHead | null;
		name?: string;
		paint?: ItemPaint | null;
		/** The rarity: a Gravestone Message has a stone for each (#1497). */
		quality?: string | null;
		styles?: ItemStylesView | null;
		type?: string | null;
	} | null;
}) {
	return (
		<ItemImg
			alt={alt}
			className={className}
			color={item?.name ? tagColours({ ...item, name: item.name }) : undefined}
			effect={
				item
					? {
							fn: drawnSpec(item),
							head: item.head,
							type: item.type,
						}
					: undefined
			}
			image={src}
			preview={preview}
			priority={priority}
			quality={item?.quality}
		/>
	);
}

/** The preview card's item for a tile. */
export const tilePreview = (item: TileItem, count?: number): ShownItem => ({
	colouredName: item.colouredName,
	count: count ?? null,
	description: item.description ?? null,
	function: item.function ?? null,
	gift: item.gift ?? null,
	head: item.head ?? null,
	image: item.image,
	itemId: item.itemId ?? null,
	level: item.level ?? null,
	levelRange: item.levelRange ?? null,
	limited: item.limited ?? null,
	name: item.name,
	paint: item.paint ?? null,
	quality: item.quality,
	serial: item.serial ?? null,
	styles: item.styles ?? null,
	type: item.type ?? null,
	typeExplanation: item.typeExplanation ?? null,
	unusual: item.unusual ?? null,
	wear: item.wear ?? null,
});

/** What a screen reader says for a tile. */
const tileLabel = (
	item: TileItem,
	unseen: boolean,
	note?: string,
	count?: number
): string =>
	[
		`${item.quality} ${styledName(plainText(item.name), item.styles)}`,
		count ? `${formatNumber(count)} copies` : null,
		item.head ? headLabel(item.head) : null,
		item.unusual ? unusualLine(item.unusual) : null,
		item.wear ? wearText(item.wear) : null,
		item.gift ? giftLabel(item.gift) : null,
		item.inBook ? "in your book" : null,
		unseen ? "new" : null,
		note,
	]
		.filter(Boolean)
		.join(", ");

/** A tile's top left corner: "New" until it was opened, "Ltd", the Unusual mark. */
function CornerWords({
	limited,
	unseen,
	unusual,
}: {
	limited: boolean;
	unseen: boolean;
	unusual?: UnusualEffectView | null;
}) {
	if (!(limited || unseen || unusual)) {
		return null;
	}
	return (
		<span className="absolute top-0.5 left-0.5 flex items-center gap-0.5">
			{unseen ? (
				<span className="inline-flex h-4 items-center rounded-full bg-brand px-1.5 font-bold text-[10px] text-brand-foreground leading-none">
					New
				</span>
			) : null}
			{limited ? (
				<span className="rounded bg-foreground px-1 font-mono text-[9px] text-background uppercase">
					Ltd
				</span>
			) : null}
			{unusual ? <UnusualMark unusual={unusual} /> : null}
		</span>
	);
}

/** Never had: dashed and grey. Had before (#1666): dimmed in its own frame. */
const unownedLook = (missing = false, past = false): string => {
	if (missing) {
		return "border-dashed opacity-40 grayscale";
	}
	return past ? "opacity-60" : "";
};

/** Top right: the item is in your collection book. */
function InBookMark({ inBook }: { inBook?: boolean }) {
	return inBook ? (
		<span
			className="absolute top-0.5 right-0.5 rounded bg-background/90 p-0.5 text-success"
			title="In your book"
		>
			<BookCheckIcon aria-hidden className="size-3" />
		</span>
	) : null;
}

/**
 * Square item tile in the old site's quality frame, with favourite heart,
 * count badge and, on a copy that was given, the gift badge. Its picture
 * opens the item preview card; `tooltip` makes the tile a focus stop even
 * without an action, so the card opens on focus.
 */
export function ItemTile({
	item: copy,
	copyId,
	favourite,
	count,
	missing,
	past,
	note,
	badge,
	selected,
	size = "md",
	onClick,
	disabled,
	tooltip = true,
	preview = true,
	priority,
}: {
	item: TileItem;
	/** Inventory id of your own copy: its card can add it to your book. */
	copyId?: string;
	favourite?: boolean;
	count?: number;
	missing?: boolean;
	/** Had before, not now (#1666): dimmed in its own frame, unlike `missing`. */
	past?: boolean;
	/** A line for the screen reader and the preview card. */
	note?: string;
	badge?: ReactNode;
	selected?: boolean;
	size?: "sm" | "md" | "lg";
	onClick?: () => void;
	disabled?: boolean;
	tooltip?: boolean;
	/** Off where the item is already shown in full next to the tile. */
	preview?: boolean;
	/** First-row tile: eager, high-priority image. */
	priority?: boolean;
}) {
	// A tile without an action and without a tooltip (e.g. inside a link, or a
	// missing card) is a picture, not a button: no no-op Tab stop, no
	// interactive content nested in an <a>.
	const interactive = Boolean(onClick) || tooltip;
	const item = asPresent(copy);
	// A present someone else wrapped hides what is inside, its card too.
	const hidden = item !== copy;
	const Tag = interactive ? "button" : "span";
	const unseen = Boolean(copy.unseen);
	const many = count !== undefined && count > 1;
	return (
		<Tag
			aria-label={tileLabel(item, unseen, note, many ? count : undefined)}
			className={cn(
				"item-frame group relative flex aspect-square items-center justify-center overflow-hidden p-1.5 disabled:cursor-not-allowed disabled:opacity-50",
				size === "sm" && "size-14",
				size === "md" && "size-20",
				size === "lg" && "size-28",
				unownedLook(missing, past),
				selected &&
					"ring-2 ring-foreground ring-offset-2 ring-offset-background",
				!onClick && "cursor-default"
			)}
			{...(interactive
				? { disabled, onClick, type: "button" as const }
				: { role: "img" })}
			{...itemFrame(missing ? null : item.quality)}
		>
			<ItemImage
				alt={styledName(plainText(item.name), item.styles)}
				item={item}
				preview={
					preview && !hidden
						? { ...tilePreview(item, count), copyId, extra: note }
						: false
				}
				priority={priority}
				src={item.image}
			/>
			<CornerWords
				limited={Boolean(item.limited)}
				unseen={unseen}
				unusual={item.unusual}
			/>
			{/* Pops in when favourited from the grid (quick favourite). */}
			<PopIcon
				className={cn(
					"absolute bottom-1 size-3.5 text-[rgb(235_75_75)]",
					// The count has the corner; a counted tile has no gift badge.
					many ? "left-1" : "right-1"
				)}
				on={Boolean(favourite)}
			>
				{favourite ? <HeartIcon className="size-full fill-current" /> : null}
			</PopIcon>
			{item.gift ? <GiftBadge gift={item.gift} /> : null}
			{copy.wrap?.self ? (
				<span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 rounded bg-background/90 px-1 font-mono text-[9px] uppercase">
					Wrapped
				</span>
			) : null}
			{/* Over the picture, between the gift badge and the heart. */}
			{item.wear && !copy.wrap ? (
				<span className="absolute inset-x-5 bottom-1 rounded-full bg-background/90 p-0.5 text-foreground">
					<WearBar wear={item.wear} />
				</span>
			) : null}
			{many ? (
				<span className="absolute right-0.5 bottom-0.5 rounded bg-background/90 px-1 font-semibold text-[11px] tabular-nums leading-4">
					x{formatNumber(count)}
				</span>
			) : null}
			<InBookMark inBook={item.inBook} />
			{badge}
		</Tag>
	);
}

export function ItemGrid({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}) {
	return (
		// The tighter gap on a phone fits a fourth tile in a 390 px wide row.
		<div
			className={cn("flex flex-wrap gap-1.5 sm:gap-2", className)}
			data-long-list="tiles"
		>
			{children}
		</div>
	);
}

export function ItemGridSkeleton({
	count = 24,
	label = "Loading items",
}: {
	count?: number;
	label?: string;
}) {
	return (
		<LoadingPart label={label} loading>
			<ItemGrid>
				{Array.from({ length: count }, (_, i) => (
					<div
						className="size-20 rounded-md"
						// biome-ignore lint/suspicious/noArrayIndexKey: static skeleton
						key={i}
						{...SKULLET_BLOCK}
					/>
				))}
			</ItemGrid>
		</LoadingPart>
	);
}

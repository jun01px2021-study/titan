"use client";

import { giftMarkText } from "@hype/contracts/item-origin";
import {
	itemImageUrl,
	normalizeQuality,
	qualityColor,
} from "@hype/contracts/items";
import { SHINY_LABEL } from "@hype/contracts/shiny";
import { unusualLine } from "@hype/contracts/unusual-effects";
import { isBrokenWear } from "@hype/contracts/weapon-wear";
import { cn } from "@hype/ui/lib/utils";
import { GiftIcon } from "lucide-react";
import type { CSSProperties } from "react";

import { BrokenMark, brokenArt } from "@/components/items/broken-mark";
import { severalOf } from "@/components/items/item-words";
import { ShinyMark } from "@/components/items/shiny-mark";
import { WearMark } from "@/components/items/weapon-wear";
import { shineRef } from "@/lib/item-shine";
import type { ItemCardProps } from "@/lib/item-slots";
import { platform } from "@/lib/platform";

/** Below this side only the count fits, as on the site's tile. */
const SMALL = 48;

/** The marks of the site's tile (items/item-tile.tsx), in the same corners. */
function PlainMarks({ item }: { item: ItemCardProps }) {
	return (
		<>
			{item.gift ? (
				<span
					className="absolute bottom-0.5 left-0.5 flex size-4 items-center justify-center rounded bg-background/90 text-brand-text"
					title={giftMarkText(item.gift)}
				>
					<GiftIcon aria-hidden className="size-3" />
				</span>
			) : null}
			{item.wear ? <WearMark wear={item.wear} /> : null}
		</>
	);
}

/**
 * The item tile without the site's item pictures (#840, #1621), as wide as its
 * box: the one tile of Titan Desktop, in the feed and in texts, and the empty
 * frame while the site's own tile loads (`picture` off). It has the marks of
 * the site's tile. What is around it names the item; the tile itself says the
 * effect of an Unusual copy, which has the purple border, and that a copy is
 * Shiny.
 */
export function PlainTile({
	item,
	picture = true,
	size,
}: {
	item: ItemCardProps;
	picture?: boolean;
	/** About how wide the box is, in CSS pixels. */
	size: number;
}) {
	const quality = normalizeQuality(item.quality) ?? "Common";
	const image = picture ? itemImageUrl(item.image) : null;
	const several = severalOf(item);
	const words = [
		item.shiny ? SHINY_LABEL : null,
		item.unusual ? unusualLine(item.unusual) : null,
	].filter(Boolean);
	return (
		<span
			className="item-frame relative flex aspect-square w-full items-center justify-center overflow-hidden p-[5%]"
			data-quality={quality.toLowerCase()}
			data-unusual={item.unusual ? "" : undefined}
			ref={shineRef(quality)}
			style={{ "--q": qualityColor(quality) } as CSSProperties}
			title={picture ? [item.name, ...words].join("\n") : undefined}
		>
			{image ? (
				// biome-ignore lint/a11y/noNoninteractiveElementInteractions: onError is a load event, not a user interaction
				// biome-ignore lint/performance/noImgElement: static item art; the launcher has no image loader
				<img
					alt=""
					className={cn("size-full object-contain", brokenArt(item.wear))}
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
			{picture ? <ShinyMark shiny={item.shiny} /> : null}
			{picture && size >= SMALL ? <PlainMarks item={item} /> : null}
			{picture && size < SMALL && isBrokenWear(item.wear) ? (
				<BrokenMark label={false} />
			) : null}
			{picture && words.length > 0 ? (
				<span className="sr-only">{words.join(", ")}</span>
			) : null}
			{several ? (
				<span className="absolute right-0.5 bottom-0.5 rounded bg-background/90 px-0.5 text-[11px] text-foreground tabular-nums leading-tight">
					x{several}
				</span>
			) : null}
		</span>
	);
}

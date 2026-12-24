"use client";

import { SHINY_LABEL } from "@hype/contracts/shiny";
import {
	type UnusualEffectView,
	unusualLine,
} from "@hype/contracts/unusual-effects";
import { cn } from "@hype/ui/lib/utils";
import { ShinyMark } from "@/components/items/shiny-mark";
import type { EffectItem } from "./effect-art";
import { ItemImg, itemFrame } from "./item-image";
import type { ShownItem } from "./preview/preview-data";

/**
 * titan's item tile for lists and rows (Recent drops, the guild log, supply
 * offers, rewards, stakes, the new items window): the picture in the item
 * frame of the backpack and the shop, a fade into the quality colour over a
 * 2px rule of it (`.item-frame`, item-frame.css), with an optional count in
 * the corner. One tile for every item list, so none shows a bare icon (#771).
 * `size` is the tile's side in CSS pixels; with `fill` the tile is as wide as
 * its box, and `size` is about how wide that is (it picks the picture).
 * An Unusual copy has the purple border (#1724). The effect is
 * the one of the item in `preview`; a tile without a card passes `unusual`.
 */
export function ItemThumb({
	alt = "",
	className,
	color,
	count,
	effect,
	fill = false,
	image,
	preview,
	priority,
	quality,
	shiny = preview ? preview.shiny : false,
	size = 32,
	unusual = preview ? preview.unusual : null,
}: {
	alt?: string;
	className?: string;
	color?: string | null;
	/** Shown as "x3" in the corner when above 1. */
	count?: number;
	effect?: EffectItem;
	fill?: boolean;
	image: string | null | undefined;
	/** As on ItemImg: the item behind the picture, or false for no card. */
	preview: ShownItem | false | null;
	priority?: boolean;
	quality: string | null | undefined;
	/** A Shiny copy (#313), when `preview` does not carry it. */
	shiny?: boolean | null;
	size?: number;
	/** The effect of the copy it shows, when `preview` does not carry it. */
	unusual?: UnusualEffectView | null;
}) {
	const frame = itemFrame(quality, { unusual });
	const small = size < 48;
	// In pixels of the tile itself: a percentage padding would be taken from
	// the row's width and squeeze the picture out of a small tile.
	// A tile that fills its box is as wide as the row, so there it is right.
	const box = fill
		? { aspectRatio: "1", padding: "5%", width: "100%" }
		: {
				height: size,
				padding: Math.round(size * (small ? 0.06 : 0.1)),
				width: size,
			};
	return (
		<span
			className={cn(
				"item-frame relative flex shrink-0 items-center justify-center overflow-hidden",
				className
			)}
			data-quality={frame["data-quality"]}
			data-unusual={frame["data-unusual"]}
			ref={frame.ref}
			style={{ ...frame.style, ...box }}
		>
			<ItemImg
				alt={alt}
				color={color}
				effect={effect}
				image={image}
				preview={preview}
				priority={priority}
				quality={quality}
				size={size}
			/>
			<ShinyMark shiny={shiny} />
			{shiny ? <span className="sr-only">{SHINY_LABEL}</span> : null}
			{unusual ? <span className="sr-only">{unusualLine(unusual)}</span> : null}
			{count !== undefined && count > 1 ? (
				<span
					className={cn(
						"absolute rounded bg-background/90 font-mono text-foreground tabular-nums",
						small
							? "top-0 right-0 px-0.5 text-[9px] leading-tight"
							: "top-1 right-1 px-1 text-[11px]"
					)}
				>
					x{count}
				</span>
			) : null}
		</span>
	);
}

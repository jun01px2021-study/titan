"use client";

import { cn } from "@hype/ui/lib/utils";

import type { EffectItem } from "./effect-art";
import { ItemImg, itemFrame } from "./item-image";
import type { PreviewItem } from "./preview/preview-data";

/**
 * titan's item tile for lists and rows (Recent drops, the guild log, supply
 * offers, rewards, stakes, the new items window): the picture in the item
 * frame of the backpack and the shop, a fade into the quality colour over a
 * 2px rule of it (`.item-frame`, item-frame.css), with an optional count in
 * the corner. One tile for every item list, so none shows a bare icon (#771).
 * `size` is the tile's side in CSS pixels.
 */
export function ItemThumb({
	alt = "",
	className,
	color,
	count,
	effect,
	image,
	preview,
	priority,
	quality,
	size = 32,
}: {
	alt?: string;
	className?: string;
	color?: string | null;
	/** Shown as "x3" in the corner when above 1. */
	count?: number;
	effect?: EffectItem;
	image: string | null | undefined;
	/** As on ItemImg: the item behind the picture, or false for no card. */
	preview?: PreviewItem | false | null;
	priority?: boolean;
	quality: string | null | undefined;
	size?: number;
}) {
	const frame = itemFrame(quality);
	const small = size < 48;
	// In pixels of the tile itself: a percentage padding would be taken from
	// the row's width and squeeze the picture out of a small tile.
	const padding = Math.round(size * (small ? 0.06 : 0.1));
	return (
		<span
			className={cn(
				"item-frame relative flex shrink-0 items-center justify-center overflow-hidden",
				className
			)}
			data-quality={frame["data-quality"]}
			ref={frame.ref}
			style={{ ...frame.style, height: size, padding, width: size }}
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

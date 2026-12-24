"use client";

// The one tile of a TF2 item (#1621): its backpack picture in the site's item
// frame, over the fade into TF2's own item colour (the yellow of a Unique).
// The TF2 builder, the weapon loadout, the Outpost and the mission editor all
// draw it. A painted item carries its paint as a dot. Given a name and an icon
// of the TF2 catalog, the picture opens the item preview card.

import { DEFAULT_ASSET_BASE, iconUrl, type TeamId } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";
import { PackageIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

import { useIsSample } from "@/components/site/skullet";
import { paintCan, paintCss, teamPaint } from "@/components/tf2/paints";

import { ItemHover } from "./preview/item-hover";

/** TF2's Unique yellow, the colour of every item that is not special. */
export const TF2_UNIQUE = "#e7b53b";
/** TF2's Unusual purple, the colour of an item with an unusual effect. */
export const TF2_UNUSUAL = "#8650ac";

/**
 * The picture; a box while it is looked up, or when the item has none. An
 * element, not a component: the preview card puts its handlers on it.
 */
function tf2Picture(src: string) {
	if (!src) {
		return (
			<PackageIcon aria-hidden className="size-1/2 text-muted-foreground" />
		);
	}
	return (
		// biome-ignore lint/performance/noImgElement: TF2 pictures are static and served as they are, from /assets or Steam's own CDN (no next/image loader)
		<img
			alt=""
			className="size-full object-contain"
			decoding="async"
			height={96}
			loading="lazy"
			src={src}
			width={96}
		/>
	);
}

export function Tf2ItemTile({
	badge,
	className,
	icon,
	name,
	paint,
	quantity = 1,
	slot = "Cosmetic",
	src,
	team,
	tone = TF2_UNIQUE,
}: {
	/** What the place adds on the tile itself (the Outpost's "TF2" mark). */
	badge?: ReactNode;
	className?: string;
	/** Backpack icon, as the catalog names it. */
	icon?: string;
	/** The item's name: the icon opens its preview card. */
	name?: string;
	/** The paint on it, as 0xRRGGBB (a team paint by its RED colour). */
	paint?: number;
	/** How many of it; written on the tile when more than one. */
	quantity?: number;
	/** The slot it goes in ("Primary", "Cosmetic 1"), for the card. */
	slot?: string;
	/** The picture's own address, where a list hands one over. */
	src?: string | null;
	/** The team it is shown on: a team paint takes that team's colour. */
	team?: TeamId;
	/** The item's quality colour; the yellow of a Unique when left out. */
	tone?: string;
}) {
	// A skeleton's sample tile is measured, never drawn: it loads no picture.
	const sample = useIsSample();
	const worn =
		paint === undefined || team === undefined ? paint : teamPaint(paint, team);
	const address = src ?? (icon ? iconUrl(DEFAULT_ASSET_BASE, icon) : "");
	const picture = sample ? null : tf2Picture(address);
	const opens = Boolean(picture && icon && name);
	return (
		<span
			className={cn(
				"item-frame relative flex aspect-square w-full items-center justify-center overflow-hidden p-1.5",
				className
			)}
			style={{ "--q": tone } as CSSProperties}
			title={opens ? undefined : name}
		>
			{picture && icon && name ? (
				<ItemHover
					item={{
						itemId: null,
						name,
						tf2: {
							color: tone === TF2_UNIQUE ? undefined : tone,
							icon,
							paint:
								worn === undefined
									? null
									: { color: worn, name: paintCan(worn)?.name ?? null },
							slot,
						},
					}}
					render={picture}
				/>
			) : (
				picture
			)}
			{worn === undefined ? null : (
				<span
					aria-hidden
					className="absolute top-1 right-1 size-3 rounded-full ring-2 ring-background"
					data-paint={paintCss(worn)}
					style={{ backgroundColor: paintCss(worn) }}
				/>
			)}
			{quantity > 1 ? (
				<span
					aria-hidden
					className="pointer-events-none absolute top-0.5 left-0.5 rounded-sm bg-background/85 px-1 font-bold text-foreground text-xs tabular-nums leading-4"
				>
					{quantity}x
				</span>
			) : null}
			{badge}
		</span>
	);
}

/** The frame of an item that has no picture yet: its name instead. */
export function Tf2NameTile({ name }: { name: string }) {
	return (
		<span className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-[min(16%,15px)] bg-muted p-1.5 text-center font-medium text-[11px] text-foreground leading-tight">
			<span className="line-clamp-4 min-w-0 break-words">{name}</span>
		</span>
	);
}

/** The frame of a slot nothing is in. */
export function Tf2EmptyTile({ children }: { children?: ReactNode }) {
	return (
		<span className="flex aspect-square w-full items-center justify-center rounded-[min(16%,15px)] bg-muted text-muted-foreground">
			{children}
		</span>
	);
}

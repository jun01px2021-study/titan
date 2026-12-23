// A TF2 item in the site's item frame: the backpack icon over the fade into
// TF2's own item colour (the yellow of a Unique). A painted item carries its
// paint as a dot, in the colour it leaves on the team shown (a team paint's
// BLU side on BLU). Given its name, the icon opens the item preview card.

import { DEFAULT_ASSET_BASE, iconUrl, type TeamId } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";
import type { CSSProperties } from "react";

import { ItemHover } from "@/components/items/preview/item-hover";
import { useIsSample } from "@/components/site/skullet";

import { paintCan, paintCss, teamPaint } from "./paints";

/** TF2's Unique yellow, the colour of every item that is not special. */
export const TF2_UNIQUE = "#e7b53b";
/** TF2's Unusual purple, the colour of an item with an unusual effect. */
export const TF2_UNUSUAL = "#8650ac";

type TileIcon =
	| {
			/** Backpack icon, as the catalog names it. */
			icon: string;
			src?: undefined;
	  }
	| {
			icon?: undefined;
			/** The picture's own address, where a list hands one over. */
			src: string;
	  };

export function Tf2ItemTile({
	className,
	icon,
	paint,
	name,
	slot,
	src,
	team = "red",
	tone = TF2_UNIQUE,
}: TileIcon & {
	className?: string;
	/** The paint on it, as 0xRRGGBB (a team paint by its RED colour). */
	paint?: number;
	/** The team it is shown on; RED when left out. */
	team?: TeamId;
	/** The item's quality colour; the yellow of a Unique when left out. */
	tone?: string;
	/** The item's name: the icon opens its preview card. */
	name?: string;
	/** The slot it goes in ("Primary", "Cosmetic 1"), for the card. */
	slot?: string;
}) {
	// A skeleton's sample tile is measured, never drawn: it loads no icon.
	const sample = useIsSample();
	const worn = paint === undefined ? undefined : teamPaint(paint, team);
	const picture = sample ? null : (
		// biome-ignore lint/performance/noImgElement: TF2 icons are static and served as they are from /assets (no next/image loader)
		<img
			alt=""
			className="size-full object-contain"
			decoding="async"
			height={96}
			loading="lazy"
			src={src ?? iconUrl(DEFAULT_ASSET_BASE, icon ?? "")}
			width={96}
		/>
	);
	return (
		<span
			className={cn(
				"item-frame relative flex aspect-square w-full items-center justify-center overflow-hidden p-1.5",
				className
			)}
			style={{ "--q": tone } as CSSProperties}
		>
			{picture && name && icon ? (
				<ItemHover
					item={{
						itemId: null,
						name,
						tf2: {
							icon,
							paint:
								worn === undefined
									? null
									: { color: worn, name: paintCan(worn)?.name ?? null },
							slot: slot ?? "Cosmetic",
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
export function Tf2EmptyTile({ children }: { children?: React.ReactNode }) {
	return (
		<span className="flex aspect-square w-full items-center justify-center rounded-[min(16%,15px)] bg-muted text-muted-foreground">
			{children}
		</span>
	);
}

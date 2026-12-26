"use client";

import { plainText, shownName } from "@hype/contracts/colour-codes";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { PlayIcon, SquareIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PictureLabel } from "@/components/core/picture-label";

import { QualityTag } from "@/components/items/item-image";
import { ItemName } from "@/components/items/item-name";
import { ItemPicture } from "@/components/items/item-picture";
import { LazyItemPreview } from "@/components/items/preview/lazy-item-preview";
import { shownItem } from "@/components/items/preview/preview-from";
import { useItemPreview } from "@/components/items/preview/use-item-preview";
import { prefersReducedMotion } from "@/lib/a11y";
import { SaleRuleBadges } from "../sale-rules";
import type { ShopItem } from "../types";
import { DealCartButton } from "./deal-cart-button";
import { artRounding } from "./front-tile";
import { shopArt } from "./shop-art";
import { OffBadge, OwnedBadge, TilePrice } from "./tile-parts";

const HOVER_DELAY_MS = 250;

/**
 * The large tile's art: the picture, or the item's preview after a short
 * hover or from the Preview chip. Nothing of the preview loads before that.
 */
function HeroArt({ item, onOpen }: { item: ShopItem; onOpen: () => void }) {
	const preview = useItemPreview(shownItem(item));
	const [playing, setPlaying] = useState(false);
	const timer = useRef<number | undefined>(undefined);
	const name = plainText(item.name);
	const can = preview.kind !== "none";
	const shown = can && playing;
	const stop = () => window.clearTimeout(timer.current);
	useEffect(() => () => window.clearTimeout(timer.current), []);
	return (
		<div
			className="shop-art relative flex min-h-56 flex-1 items-center justify-center overflow-hidden"
			onPointerEnter={(e) => {
				if (can && e.pointerType === "mouse" && !prefersReducedMotion()) {
					timer.current = window.setTimeout(
						() => setPlaying(true),
						HOVER_DELAY_MS
					);
				}
			}}
			onPointerLeave={(e) => {
				stop();
				if (e.pointerType === "mouse") {
					setPlaying(false);
				}
			}}
			{...shopArt(item.quality)}
		>
			<span aria-hidden className="shop-rays" />
			{shown ? (
				<div className="relative w-full p-3">
					<LazyItemPreview compact item={preview.item} />
				</div>
			) : (
				// Stretched, not a height of 100%: on phones the art has only a least
				// height, and what the site draws itself would be 0 px high (#2112).
				<button
					className="relative flex w-full items-center justify-center self-stretch p-6 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
					onClick={onOpen}
					tabIndex={-1}
					type="button"
				>
					<PictureLabel label={`Open ${name}`}>
						<ItemPicture
							className={cn("max-h-64", artRounding(item.type))}
							item={item}
							preview={false}
							priority
							size={256}
						/>
					</PictureLabel>
				</button>
			)}
			<OffBadge sale={item.sale} />
			<OwnedBadge itemId={item.id} />
			{can ? (
				<Button
					className="absolute right-2 bottom-2 z-10 max-md:h-11"
					onClick={() => {
						stop();
						setPlaying((on) => !on);
					}}
					size="sm"
					variant="secondary"
				>
					{shown ? <SquareIcon /> : <PlayIcon />}
					{shown ? "Close preview" : "Preview"}
				</Button>
			) : null}
		</div>
	);
}

/** The large deal. */
export function HeroTile({
	item,
	onInspect,
	className,
}: {
	item: ShopItem;
	onInspect: (itemId: string) => void;
	className?: string;
}) {
	const open = () => onInspect(item.id);
	return (
		<article
			className={cn(
				"shop-tile relative flex min-h-[372px] min-w-0 flex-col overflow-hidden rounded-xl bg-card",
				className
			)}
		>
			<HeroArt item={item} onOpen={open} />
			<div className="flex flex-wrap items-end justify-between gap-3 p-3">
				<button
					className="flex min-w-0 flex-col items-start gap-1.5 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
					onClick={open}
					type="button"
				>
					<ItemName
						className="font-display font-extrabold text-3xl uppercase leading-none"
						lines={3}
						name={shownName(item)}
					/>
					<QualityTag quality={item.quality} />
					<SaleRuleBadges rules={item.saleRules} />
					<TilePrice className="text-[34px]" item={item} />
				</button>
				<DealCartButton itemId={item.id} rules={item.saleRules} />
			</div>
		</article>
	);
}

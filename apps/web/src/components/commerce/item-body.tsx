"use client";

// The card of one shop item: its picture or preview, its text, its other
// rarities, its price and its buttons. Shown in the shop's window
// (item-dialog.tsx) and inside a picker's own window (item-view.tsx).
import { shownName } from "@hype/contracts/colour-codes";
import { SITE_THEME_TYPE } from "@hype/contracts/site-items";
import { Badge } from "@hype/ui/components/badge";
import { Button } from "@hype/ui/components/button";
import {
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { cn } from "@hype/ui/lib/utils";
import {
	ArrowLeftRightIcon,
	ShoppingBasketIcon,
	ShoppingCartIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { type ReactNode, useState } from "react";

import { CreditsIcon } from "@/components/core/currency-icon";
import { Credits } from "@/components/core/num";
import { TryThemeButton } from "@/components/flair/try-theme-button";
import { ItemName } from "@/components/items/item-name";
import { ItemNumberLines } from "@/components/items/item-numbers";
import { ItemTile } from "@/components/items/item-tile";
import {
	itemKindLabel,
	TypeExplanation,
} from "@/components/items/item-type-info";
import { MvmOnlyBadge } from "@/components/items/mvm-only";
import { WindowItemPreview } from "@/components/items/preview/lazy-item-preview";
import {
	CopyCommandButton,
	PreviewToggle,
} from "@/components/items/preview/preview-actions";
import { shownItem } from "@/components/items/preview/preview-from";
import { SoundPackNote } from "@/components/items/preview/sound-pack-note";
import { useItemPreview } from "@/components/items/preview/use-item-preview";
import { ShareToFeedButton } from "@/components/items/share/share-to-feed";
import { PaintShopNote } from "@/components/paint/paint-shop-note";
import { TitleSizeShopNote } from "@/components/title-size/title-size-shop-note";
import { steamSignInUrl } from "@/lib/steam-sign-in";

import { FavouriteButton } from "./favourites";
import { QualityTag } from "./item-visuals";
import { OwnedCount } from "./owned-count";
import { PictureOrBlock } from "./sample-art";
import type { ShopItemDetail, ShopVariant } from "./types";
import type { ItemPurchase } from "./use-item-purchase";

/** The item's name, its discount, and what kind of item it is. */
function ItemHeading({
	as,
	item,
}: {
	as: "text" | "title";
	item: ShopItemDetail;
}) {
	const name = (
		<>
			<ItemName name={shownName(item)} />
			{item.sale > 0 ? (
				<Badge variant="destructive">{Math.round(item.sale * 100)}% OFF</Badge>
			) : null}
		</>
	);
	const facts = (
		<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
			<QualityTag quality={item.quality} />
			<span className="text-xs">{itemKindLabel(item)}</span>
			<MvmOnlyBadge item={item} />
			<OwnedCount className="text-xs" itemId={item.id} />
		</div>
	);
	if (as === "text") {
		return (
			<div className="flex flex-col gap-2">
				<h3 className="flex items-center gap-2 font-medium text-base leading-none">
					{name}
				</h3>
				<div className="text-muted-foreground text-sm">{facts}</div>
			</div>
		);
	}
	return (
		<DialogHeader>
			<DialogTitle className="flex items-center gap-2">{name}</DialogTitle>
			<DialogDescription render={<div />}>{facts}</DialogDescription>
		</DialogHeader>
	);
}

/**
 * The item: its picture, or its in-game preview (ItemPreview) while Preview
 * is on, then its text and actions. Preview shows only for items that get a
 * preview; Copy command only for items the server can preview in game.
 */
export function ItemBody({
	item,
	buying,
	equip,
	heading = "title",
	onSelect,
	share = true,
}: {
	item: ShopItemDetail;
	/** Its price, Buy now and Add to cart (useItemPurchase). */
	buying: ItemPurchase;
	/** Equip, for an item the player owns. */
	equip?: ReactNode;
	/** "text" where the window keeps a title of its own (the phone's sheet). */
	heading?: "text" | "title";
	onSelect?: (itemId: string) => void;
	/** Off inside a picker: sharing opens a window, and there is only one. */
	share?: boolean;
}) {
	const preview = useItemPreview(shownItem(item));
	const [previewing, setPreviewing] = useState(false);
	const shown = previewing && preview.kind !== "none";
	return (
		<div className="grid gap-4">
			<ItemHeading as={heading} item={item} />
			{shown ? (
				<WindowItemPreview item={preview.item} />
			) : (
				<PictureOrBlock className="mx-auto aspect-square w-48 rounded-md">
					<ItemTile
						className="mx-auto"
						item={item}
						// The dialog already shows this item in full: no preview card.
						preview={false}
						size={192}
						sizes="192px"
						tooltip={false}
					/>
				</PictureOrBlock>
			)}
			{item.type === SITE_THEME_TYPE ? (
				<TryThemeButton className="w-full" legacyId={item.legacyId} />
			) : null}
			{equip}
			<Variants onSelect={onSelect} variants={item.variants} />
			{item.description ? (
				<p className="whitespace-pre-line text-muted-foreground text-sm">
					{item.description}
				</p>
			) : null}
			<SoundPackNote item={preview.item} />
			<PaintShopNote item={item} />
			<TitleSizeShopNote type={item.type} />
			<TypeExplanation text={item.typeExplanation} />
			{item.levelRange && item.levelRange.max > item.levelRange.min ? (
				<p className="text-muted-foreground text-xs">
					Each copy rolls its own level between {item.levelRange.min} and{" "}
					{item.levelRange.max} when you get it.
				</p>
			) : null}
			{item.numbers ? (
				<ItemNumberLines
					className="text-muted-foreground text-xs"
					numbers={item.numbers}
				/>
			) : null}
			<DialogFooter className="flex-wrap gap-2 sm:justify-between">
				<div className="flex flex-wrap gap-2">
					<FavouriteButton itemId={item.id} withLabel />
					<Button
						nativeButton={false}
						render={
							<Link href={`/market/${item.legacyId ?? item.id}` as Route} />
						}
						size="sm"
						variant="outline"
					>
						<ArrowLeftRightIcon />
						Market
					</Button>
					{preview.kind === "none" ? null : (
						<PreviewToggle
							onToggle={() => setPreviewing((on) => !on)}
							open={shown}
						/>
					)}
					{item.previewable ? (
						<CopyCommandButton
							command={`/preview ${item.legacyId ?? item.id}`}
						/>
					) : null}
					{share ? (
						<ShareToFeedButton
							name={item.name}
							target={{ place: "shop", ref: item.id }}
							variant="ghost"
						/>
					) : null}
				</div>
				<div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:justify-end">
					<OldPrice item={item} />
					<ItemActions
						addPending={buying.addPending}
						affordable={buying.credits >= item.salePrice}
						buyPending={buying.buyPending}
						item={item}
						onAdd={buying.onAdd}
						onBuy={buying.onBuy}
						signedIn={buying.signedIn}
					/>
				</div>
			</DialogFooter>
		</div>
	);
}

/** The price before today's discount; nothing without one. */
function OldPrice({ item }: { item: ShopItemDetail }) {
	return item.sale > 0 && item.purchasable ? (
		<s className="text-muted-foreground text-sm tabular-nums">
			<span className="sr-only">Was </span>
			<Credits cents={item.price} />
			<span className="sr-only"> credits</span>
		</s>
	) : null;
}

/** The other rarities of the same base item (TF2 style), lowest first. */
function Variants({
	variants,
	onSelect,
}: {
	variants?: ShopVariant[];
	onSelect?: (itemId: string) => void;
}) {
	if (!variants || variants.length < 2) {
		return null;
	}
	return (
		<div className="space-y-1.5">
			<p className="text-muted-foreground text-xs">Also in other rarities</p>
			<div className="flex flex-wrap gap-1.5">
				{variants.map((v) => (
					<button
						aria-current={v.current ? "true" : undefined}
						className={cn(
							"flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors",
							v.current ? "border-foreground" : "hover:bg-muted",
							!(onSelect || v.current) && "cursor-default"
						)}
						disabled={v.current || !onSelect}
						key={v.id}
						onClick={() => onSelect?.(v.id)}
						type="button"
					>
						<QualityTag quality={v.quality} />
						<CreditsIcon className="size-3" />
						<span className="tabular-nums">
							<Credits cents={v.salePrice} />
							<span className="sr-only"> credits</span>
						</span>
					</button>
				))}
			</div>
		</div>
	);
}

function ItemActions({
	item,
	signedIn,
	affordable,
	onBuy,
	onAdd,
	buyPending,
	addPending,
}: {
	item: ShopItemDetail;
	signedIn: boolean;
	affordable: boolean;
	onBuy: () => void;
	onAdd: () => void;
	buyPending: boolean;
	addPending: boolean;
}) {
	if (!signedIn) {
		return (
			<Button
				nativeButton={false}
				render={<a href={steamSignInUrl("/shop")} />}
				size="sm"
			>
				Sign in to buy
				{item.purchasable ? (
					<>
						{" "}
						·
						<CreditsIcon className="size-3.5" />
						<Credits cents={item.salePrice} />
						<span className="sr-only"> credits</span>
					</>
				) : null}
			</Button>
		);
	}
	if (!item.purchasable) {
		return (
			<Button disabled size="sm" variant="outline">
				This item is not purchasable
			</Button>
		);
	}
	return (
		<div className="flex gap-2">
			<Button
				aria-label="Add to cart"
				busy={addPending}
				onClick={onAdd}
				size="sm"
				variant="outline"
			>
				<ShoppingBasketIcon />
			</Button>
			<Button
				busy={buyPending}
				disabled={!affordable}
				onClick={onBuy}
				size="sm"
			>
				<ShoppingCartIcon />
				{affordable ? "Buy now" : "Not enough credits"} ·
				<CreditsIcon className="size-3.5" />
				<Credits cents={item.salePrice} />
			</Button>
		</div>
	);
}

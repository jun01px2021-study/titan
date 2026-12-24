"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { findFlairItem, flairPriceCents } from "@hype/contracts/flair-catalog";
import { Button } from "@hype/ui/components/button";
import type { Route } from "next";
import Link from "next/link";

import { lookItemId } from "@/components/commerce/shop-filters";
import { siteShopRef } from "@/components/commerce/site-shop";
import { useItemDialog } from "@/components/commerce/use-item-dialog";
import { CurrencyAmount } from "@/components/core/currency-amount";

import { ThemeThumb } from "./theme-scene";
import { useMyFlair } from "./use-my-flair";
import { WearButton } from "./wear-button";

/**
 * Under a profile that tries a theme on (#1616, `?try=theme-titan`): what it
 * is, how to get or wear it, and the way back to the profile as it is.
 */
export function ThemeTryBar({ id, steamId }: { id: string; steamId: string }) {
	const { mine } = useMyFlair();
	const shopItem = useItemDialog();
	const item = findFlairItem(id);
	if (!item) {
		return null;
	}
	const owned = mine.data?.owned.includes(id);
	const cents = flairPriceCents(item);
	const saleId = lookItemId(siteShopRef("flair", id));
	return (
		<>
			<section
				aria-label="Trying a profile theme"
				className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-xl flex-wrap items-center gap-3 rounded-2xl bg-popover p-3 text-popover-foreground shadow-2xl md:bottom-6"
			>
				<ThemeThumb className="h-12 w-19 shrink-0 rounded-lg" id={id} />
				{/* The buttons go under the words where both do not fit. */}
				<div className="min-w-40 flex-1">
					<p className="truncate font-semibold text-sm">
						{plainText(item.name)}
					</p>
					<p className="text-muted-foreground text-xs">
						Only you see this until you wear it.
					</p>
				</div>
				<div className="ml-auto flex shrink-0 gap-2">
					<Button
						nativeButton={false}
						render={<Link href={`/u/${steamId}` as Route} scroll={false} />}
						variant="ghost"
					>
						Close
					</Button>
					{owned ? <WearButton id={id} /> : null}
					{owned || cents === null || saleId === null ? null : (
						<Button
							disabled={mine.isPending}
							onClick={() => shopItem.open(saleId)}
						>
							Buy for <CurrencyAmount amount={cents} currency="credits" />
						</Button>
					)}
				</div>
			</section>
			{shopItem.layer}
		</>
	);
}

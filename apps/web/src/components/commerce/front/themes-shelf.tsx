"use client";

import { plainText, shownName } from "@hype/contracts/colour-codes";
import { themePieceId } from "@hype/contracts/flair-catalog";
import { siteFlairOfImage } from "@hype/contracts/site-items";
import { Skeleton } from "@hype/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { ArrowRightIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { BannerArt } from "@/components/flair/art";
import { ThemeBannerMotion } from "@/components/flair/theme-scene";
import { ItemName } from "@/components/items/item-name";
import { SectionTitle } from "@/components/supply/section-title";
import { api } from "@/lib/api-client";

import {
	DEFAULT_SHOP_FILTERS,
	SITE_LOOK_CATEGORY,
	SITE_SHELF_HREF,
	shopItemsQuery,
	THEME_KIND,
} from "../shop-filters";
import type { Paged, ShopItem } from "../types";
import { SWIPE_ROW } from "./deals-shelf";
import { OffBadge, OwnedBadge, TilePrice } from "./tile-parts";

const WIDTH = "@2xl:w-auto w-72 shrink-0 snap-start";
const SAMPLES = ["a", "b", "c"];
/** Two full rows on a wide screen; "See all" has the rest. */
const SHOWN = 6;

/** The themes on sale, the newest first. */
const useThemes = () =>
	useQuery({
		queryFn: () =>
			api.get<Paged<ShopItem>>(
				"/api/commerce/shop/items",
				shopItemsQuery(
					{ ...DEFAULT_SHOP_FILTERS, category: SITE_LOOK_CATEGORY, order: "3" },
					THEME_KIND
				)
			),
		// Under ["commerce"]: a purchase refreshes it with the rest of the shop.
		queryKey: ["commerce", "shop", "themes"],
		retry: false,
	});

/** One theme: its own banner, moving, as wide as it is on a profile. */
function ThemeTile({
	item,
	onInspect,
	theme,
}: {
	item: ShopItem;
	onInspect: (itemId: string) => void;
	theme: string;
}) {
	return (
		<article
			className={`shop-tile relative overflow-hidden rounded-xl bg-card ${WIDTH}`}
		>
			<button
				aria-label={`Open ${plainText(item.name)}`}
				className="block w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
				onClick={() => onInspect(item.id)}
				type="button"
			>
				<span className="relative block aspect-[8/3] overflow-hidden bg-tint">
					<BannerArt id={themePieceId(theme, "banner") ?? theme} />
					<ThemeBannerMotion theme={theme} />
				</span>
				<span className="flex items-center justify-between gap-3 p-3">
					<ItemName
						className="min-w-0 font-medium text-sm"
						lines={1}
						name={shownName(item)}
					/>
					<TilePrice className="text-lg" item={item} />
				</span>
			</button>
			<OffBadge sale={item.sale} />
			<OwnedBadge itemId={item.id} />
		</article>
	);
}

/**
 * The profile themes (#1781): whole looks need a wide picture, so they have a
 * row of their own on the front page. Not drawn when none is on sale.
 */
export function ThemesShelf({
	onInspect,
}: {
	onInspect: (itemId: string) => void;
}) {
	const { data, isPending } = useThemes();
	const themes = (data?.items ?? [])
		.flatMap((item) => {
			const theme = siteFlairOfImage(item.image);
			return theme ? [{ item, theme }] : [];
		})
		.slice(0, SHOWN);
	if (!isPending && themes.length === 0) {
		return null;
	}
	return (
		<section aria-labelledby="shop-themes" className="@container space-y-3">
			<div className="flex items-end justify-between gap-3">
				<SectionTitle id="shop-themes" title="Profile themes" />
				<Link
					className="inline-flex shrink-0 items-center gap-1 font-medium text-brand-text text-sm hover:underline max-md:min-h-11"
					href={`${SITE_SHELF_HREF}&kind=${THEME_KIND}` as Route}
				>
					See all
					<ArrowRightIcon aria-hidden className="size-3.5" />
				</Link>
			</div>
			<div className="@2xl:grid @2xl:grid-cols-2 @4xl:grid-cols-3 @2xl:gap-3">
				<div className={SWIPE_ROW}>
					{isPending
						? SAMPLES.map((id) => (
								<Skeleton className={`h-40 rounded-xl ${WIDTH}`} key={id} />
							))
						: themes.map(({ item, theme }) => (
								<ThemeTile
									item={item}
									key={item.id}
									onInspect={onInspect}
									theme={theme}
								/>
							))}
				</div>
			</div>
		</section>
	);
}

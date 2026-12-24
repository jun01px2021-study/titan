"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { findFlairItem, themeSetIds } from "@hype/contracts/flair-catalog";
import { bundlePath } from "@hype/contracts/shop-bundles";
import { Button } from "@hype/ui/components/button";
import type { Route } from "next";
import Link from "next/link";

import { useMyBundle } from "@/components/commerce/bundles/use-bundles";
import { CurrencyAmount } from "@/components/core/currency-amount";

import { ThemeThumb } from "@/components/flair/theme-scene";
import { useMyFlair } from "./use-my-flair";
import { WearButton, WearSetButton } from "./wear-button";

/** The way to the bundle, with what the rest of the set costs this player. */
function GetTheSet({ id }: { id: string }) {
	const price = useMyBundle(id).data?.price;
	return (
		<Button
			nativeButton={false}
			render={<Link href={bundlePath(id) as Route} />}
		>
			Get the set
			{price === undefined ? null : (
				<>
					{" "}
					for <CurrencyAmount amount={price} currency="credits" />
				</>
			)}
		</Button>
	);
}

/**
 * Under a profile that tries a theme on (#1616, `?try=theme-titan`) with its
 * whole set (#1850): what it is, how to get or wear it, and the way back to
 * the profile as it is.
 */
export function ThemeTryBar({ id, steamId }: { id: string; steamId: string }) {
	const { mine } = useMyFlair();
	const item = findFlairItem(id);
	if (!item) {
		return null;
	}
	const set = themeSetIds(id);
	const owned = new Set(mine.data?.owned);
	const whole = set.every((piece) => owned.has(piece));
	return (
		<section
			aria-label="Trying a profile theme"
			className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-xl flex-wrap items-center gap-3 rounded-2xl bg-popover p-3 text-popover-foreground shadow-2xl md:bottom-6"
		>
			<ThemeThumb className="h-12 w-19 shrink-0 rounded-lg" id={id} />
			{/* The buttons go under the words where both do not fit. */}
			<div className="min-w-40 flex-1">
				<p className="truncate font-semibold text-sm">{plainText(item.name)}</p>
				<p className="text-muted-foreground text-xs">
					The whole set. Only you see this until you wear it.
				</p>
			</div>
			<div className="ml-auto flex shrink-0 flex-wrap justify-end gap-2">
				<Button
					nativeButton={false}
					render={<Link href={`/u/${steamId}` as Route} scroll={false} />}
					variant="ghost"
				>
					Close
				</Button>
				{whole ? <WearSetButton ids={set} /> : null}
				{!whole && owned.has(id) ? (
					<WearButton id={id} variant="outline" />
				) : null}
				{/* A theme that is not out yet has no bundle to get. */}
				{whole || mine.isPending || item.event ? null : <GetTheSet id={id} />}
			</div>
		</section>
	);
}

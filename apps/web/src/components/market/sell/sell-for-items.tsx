"use client";

import { plainText } from "@hype/contracts/colour-codes";
import {
	LISTING_WANT_MAX_KINDS,
	LISTING_WANT_MAX_QUANTITY,
} from "@hype/contracts/market-exchange-limits";
import { Button } from "@hype/ui/components/button";
import { MinusIcon, PlusIcon, SearchIcon, XIcon } from "lucide-react";
import { useState } from "react";

import { CatalogPickerDialog } from "@/components/items/picker/catalog-pick";
import type { PickerItem } from "@/components/items/picker/item-picker";
import { ItemImage } from "@/components/market/item-tile";
import { marketPickerItem } from "@/components/market/market-picker";
import type { Items, MarketItem } from "@/components/market/types";
import { MARKET_KEY } from "@/components/market/use-market-action";
import { api } from "@/lib/api-client";

/** One thing the seller asks for: a catalogue item and how many. */
export interface WantDraft {
	item: MarketItem;
	quantity: number;
}

/** The request body form of the chosen wants. */
export const wantsBody = (wants: WantDraft[]) =>
	wants.map((w) => ({ itemId: w.item.id, quantity: w.quantity }));

async function searchWantable(search: string) {
	const res = await api.get<Items<MarketItem>>("/api/market/wantable", {
		search,
	});
	return res.items;
}

/**
 * "Sell for items": pick up to four catalogue items to ask for in the shared
 * item picker, each with a quantity. The chosen wants sit on top as tiles.
 */
export function SellForItems({
	wants,
	onChange,
	exclude,
}: {
	wants: WantDraft[];
	onChange: (wants: WantDraft[]) => void;
	/** The item being sold: it cannot be asked for. */
	exclude?: string;
}) {
	const [picking, setPicking] = useState(false);
	const full = wants.length >= LISTING_WANT_MAX_KINDS;
	const chosen = new Set(wants.map((w) => w.item.id));
	const blocked = (item: MarketItem) => {
		if (item.id === exclude) {
			return "This is the item you are selling";
		}
		if (full && !chosen.has(item.id)) {
			return `Up to ${LISTING_WANT_MAX_KINDS} items: remove one first`;
		}
		return null;
	};
	const toItem = (item: MarketItem): PickerItem => ({
		...marketPickerItem(item.id, item),
		blocked: blocked(item),
	});
	const toggle = (item: MarketItem) =>
		onChange(
			chosen.has(item.id)
				? wants.filter((w) => w.item.id !== item.id)
				: [...wants, { item, quantity: 1 }]
		);
	const setQuantity = (id: string, quantity: number) =>
		onChange(
			wants.map((w) =>
				w.item.id === id
					? {
							...w,
							quantity: Math.min(
								LISTING_WANT_MAX_QUANTITY,
								Math.max(1, quantity)
							),
						}
					: w
			)
		);

	return (
		<div className="space-y-3 rounded-xl bg-muted p-3">
			<div>
				<h3 className="font-semibold text-sm">Items you want</h3>
				<p className="text-muted-foreground text-xs">
					Up to {LISTING_WANT_MAX_KINDS} different items, 1 to{" "}
					{LISTING_WANT_MAX_QUANTITY} of each. The first player who has all of
					them gets your item at once.
				</p>
			</div>
			{wants.length > 0 ? (
				<ul aria-label="Wanted items" className="flex flex-wrap gap-2">
					{wants.map((want) => {
						const name = `${want.item.quality} ${plainText(want.item.name)}`;
						return (
							<li
								className="flex items-center gap-2 rounded-xl bg-card py-1.5 pr-1.5 pl-2"
								key={want.item.id}
							>
								<ItemImage className="size-10 shrink-0" item={want.item} />
								<div className="min-w-0">
									<p className="max-w-36 truncate font-medium text-xs">
										{name}
									</p>
									<div className="flex items-center gap-1">
										<Button
											aria-label={`One fewer ${name}`}
											disabled={want.quantity <= 1}
											onClick={() =>
												setQuantity(want.item.id, want.quantity - 1)
											}
											size="icon-xs"
											type="button"
											variant="ghost"
										>
											<MinusIcon />
										</Button>
										<span className="w-5 text-center text-sm tabular-nums">
											{want.quantity}
										</span>
										<Button
											aria-label={`One more ${name}`}
											disabled={want.quantity >= LISTING_WANT_MAX_QUANTITY}
											onClick={() =>
												setQuantity(want.item.id, want.quantity + 1)
											}
											size="icon-xs"
											type="button"
											variant="ghost"
										>
											<PlusIcon />
										</Button>
									</div>
								</div>
								<Button
									aria-label={`Remove ${name}`}
									onClick={() =>
										onChange(wants.filter((w) => w.item.id !== want.item.id))
									}
									size="icon-xs"
									type="button"
									variant="ghost"
								>
									<XIcon />
								</Button>
							</li>
						);
					})}
				</ul>
			) : null}
			<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
				<Button
					onClick={() => setPicking(true)}
					size="sm"
					type="button"
					variant="secondary"
				>
					<SearchIcon aria-hidden="true" />
					{wants.length > 0 ? "Change items" : "Pick items"}
				</Button>
				{full ? (
					<p className="text-muted-foreground text-xs">
						{LISTING_WANT_MAX_KINDS} items chosen. Remove one to add another.
					</p>
				) : null}
			</div>
			<CatalogPickerDialog
				description="Tap an item to ask for it, tap it again to drop it. Gift cards and EXP packs cannot be asked for: ask for credits on top instead."
				footer={`${wants.length} of ${LISTING_WANT_MAX_KINDS} picked`}
				minSearch={0}
				onOpenChange={setPicking}
				onToggle={toggle}
				open={picking}
				picked={wants.map((w) => w.item.id)}
				pickedItems={wants.map((w) => w.item)}
				queryKey={(q) => [...MARKET_KEY, "wantable", q]}
				search={searchWantable}
				title="Items you want"
				toItem={toItem}
			/>
		</div>
	);
}

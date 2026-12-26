"use client";

import { Button } from "@hype/ui/components/button";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { Num } from "@/components/core/num";

import { currencyOf, giftPrice, type Kind } from "./gift-purchase";
import { GetCurrencyButton } from "./swap/get-currency-button";
import type { Recipient, ShopItem } from "./types";

/** What the buyer picks for a gift, kept while they get credits or gems. */
export interface GiftChoices {
	offFeed: boolean;
	recipient: Recipient | null;
}

export const giftPlace = (item: ShopItem) => `gift:${item.id}`;

/** What it costs today, after the old price while it is on sale. */
export function GiftPrice({ item, kind }: { item: ShopItem; kind: Kind }) {
	const price = giftPrice(item, kind);
	return (
		<>
			{price < item.price ? (
				<>
					<s className="text-muted-foreground">
						<span className="sr-only">Was </span>
						<Num value={item.price} />
					</s>
					<span className="sr-only">, now </span>
				</>
			) : null}
			<CurrencyAmount amount={price} currency={currencyOf(kind)} />
		</>
	);
}

/** Sends the gift, or gets the credits or gems for it first (#2057). */
export function GiftBuyButton({
	balance,
	busy,
	choices,
	item,
	kind,
	onBuy,
}: {
	/** What the buyer has of the gift's currency. */
	balance: number;
	/** Buying already, or no player picked yet. */
	busy: boolean;
	choices: GiftChoices;
	item: ShopItem;
	kind: Kind;
	onBuy: (button: HTMLElement) => void;
}) {
	const price = giftPrice(item, kind);
	if (balance < price) {
		return (
			<GetCurrencyButton
				amount={price - balance}
				back={`/gifts?item=${item.id}`}
				currency={currencyOf(kind)}
				keep={{ choices, place: giftPlace(item) }}
			/>
		);
	}
	return (
		<Button busy={busy} onClick={(e) => onBuy(e.currentTarget)}>
			{kind === "exppack" ? "Buy" : "Send"} for
			<GiftPrice item={item} kind={kind} />
		</Button>
	);
}

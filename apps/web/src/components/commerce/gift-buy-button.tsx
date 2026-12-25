"use client";

import { Button } from "@hype/ui/components/button";

import { CurrencyAmount } from "@/components/core/currency-amount";

import { currencyOf, type Kind } from "./gift-purchase";
import { GetCurrencyButton } from "./swap/get-currency-button";
import type { Recipient, ShopItem } from "./types";

/** What the buyer picks for a gift, kept while they get credits or gems. */
export interface GiftChoices {
	offFeed: boolean;
	recipient: Recipient | null;
}

export const giftPlace = (item: ShopItem) => `gift:${item.id}`;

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
	const currency = currencyOf(kind);
	if (balance < item.price) {
		return (
			<GetCurrencyButton
				amount={item.price - balance}
				back={`/gifts?item=${item.id}`}
				currency={currency}
				keep={{ choices, place: giftPlace(item) }}
			/>
		);
	}
	return (
		<Button busy={busy} onClick={(e) => onBuy(e.currentTarget)}>
			{kind === "exppack" ? "Buy" : "Send"} for
			<CurrencyAmount amount={item.price} currency={currency} />
		</Button>
	);
}

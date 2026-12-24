// The currency icons of the cards: an amount is the icon and the number, the
// same as `CurrencyAmount` on the website.
//
// assets/currency holds the website's 96 px art (apps/web/public/art/currency)
// as PNG: resvg cannot read WebP.
import { readFileSync } from "node:fs";

import { type CardNode, h, img } from "./h";

export type CardCurrency = "credits" | "gems" | "luckycoins" | "tickets" | "xp";

const art = (currency: CardCurrency): string => {
	const png = readFileSync(
		new URL(`../../assets/currency/${currency}.png`, import.meta.url)
	);
	return `data:image/png;base64,${png.toString("base64")}`;
};

/** Read once, when the bot starts. */
const ICONS: Record<CardCurrency, string> = {
	credits: art("credits"),
	gems: art("gems"),
	luckycoins: art("luckycoins"),
	tickets: art("tickets"),
	xp: art("xp"),
};

const ICON_SIZE = 1.1;
const ICON_GAP = 0.3;

/** How much wider the icon makes a figure, in font sizes. */
export const ICON_WIDTH = ICON_SIZE + ICON_GAP;

/** A figure with its currency's icon before it; without a currency as it is. */
export const withIcon = (
	currency: CardCurrency | undefined,
	fontSize: number,
	figure: CardNode
): CardNode => {
	if (!currency) {
		return figure;
	}
	const size = Math.round(fontSize * ICON_SIZE);
	return h(
		{
			alignItems: "center",
			gap: Math.round(fontSize * ICON_GAP),
			minWidth: 0,
		},
		img(ICONS[currency], size, size),
		figure
	);
};

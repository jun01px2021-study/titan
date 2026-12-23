// How a copy looks with the styles its owner picked (#1678). The styles, their
// words and the level after a name are @hype/contracts/item-styles; this file
// adds the colours a copy is drawn in and the title a player wears with it.
// Pure: no React.
import { type ItemPaint, paintColour } from "@hype/contracts/item-paint";
import {
	type ItemStyle,
	type ItemStylesView,
	itemStylesOf,
	shownStyleLevel,
} from "@hype/contracts/item-styles";
import { normalizeQuality, qualityHex } from "@hype/contracts/items";
import {
	formatTitleGradient,
	parseTitleGradient,
	titleGradientOf,
} from "@hype/contracts/title-gradient";
import type { TitleRef } from "@hype/contracts/titles-catalog";
import type { UnusualEffectView } from "@hype/contracts/unusual-effects";

import { shownWords } from "../paint/paint-look";

/** What the colours of a copy come from. */
interface ColouredCopy {
	function?: string | null;
	paint?: ItemPaint | null;
	quality?: string | null;
	styles?: ItemStylesView | null;
}

/** A title or name tag, for the preview of the picker. */
export interface StyledCopy extends ColouredCopy {
	name: string;
	/** Registry key of a role or result title; its gradient may be a preset. */
	titleKey?: string | null;
	unusual?: UnusualEffectView | null;
}

const HEX = /^#?([0-9a-f]{6})$/i;
/** The colour of an item without a known rarity (Common's grey). */
const FALLBACK = "7E7E7E";

/**
 * The one colour of a copy, "RRGGBB", as the server works out a worn title's
 * (services/titles/equipped.ts): its paint's, its own, else its rarity's.
 */
function plainColour(item: ColouredCopy): string {
	const painted = item.paint ? paintColour(item.paint) : "";
	const own = painted || HEX.exec((item.function ?? "").trim())?.[1];
	if (own) {
		return own.toUpperCase();
	}
	const quality = normalizeQuality(item.quality);
	return quality ? qualityHex(quality).replace("#", "") : FALLBACK;
}

const isStill = (item: ColouredCopy): boolean =>
	Boolean(item.styles?.picked.includes("still"));

/**
 * The colour or gradient a copy is drawn in: its paint, else its own function.
 * One plain colour where its owner picked still colours.
 */
export function drawnSpec(item: ColouredCopy): string | null | undefined {
	const spec = item.paint?.spec ?? item.function;
	return isStill(item) && parseTitleGradient(spec) ? plainColour(item) : spec;
}

/** `styles` with one of them switched on or off. */
export const pickStyle = (
	styles: ItemStylesView | null | undefined,
	style: ItemStyle,
	on: boolean
): ItemStylesView | null =>
	styles
		? {
				...styles,
				picked: itemStylesOf(
					on
						? [...styles.picked, style]
						: styles.picked.filter((id) => id !== style)
				),
			}
		: null;

/** The title or tag a player wears with this copy, for `WornTitle`. */
export function wornTitleOf(item: StyledCopy): TitleRef {
	const gradient = titleGradientOf({
		gradient: item.paint?.spec ?? item.function,
		// A paint covers the colours the key brings.
		key: item.paint ? null : item.titleKey,
	});
	const level = shownStyleLevel(item.styles);
	const quiet = item.styles?.picked.includes("quiet");
	return {
		color: plainColour(item),
		...(gradient && !isStill(item)
			? { gradient: formatTitleGradient(gradient) }
			: {}),
		id: "",
		...(level ? { level } : {}),
		name: shownWords(item.name),
		...(item.unusual && !quiet ? { unusual: item.unusual } : {}),
	};
}

// How a copy looks with the styles its owner picked (#1678). The styles, their
// words and the level after a name are @hype/contracts/item-styles, the colours
// a copy is drawn in ./drawn-spec; this file adds the title a player wears
// with it.
// Pure: no React.
import {
	type ItemStyle,
	type ItemStylesView,
	itemStylesOf,
	shownStyleLevel,
} from "@hype/contracts/item-styles";
import {
	formatTitleGradient,
	titleGradientOf,
} from "@hype/contracts/title-gradient";
import type { TitleRef } from "@hype/contracts/titles-catalog";
import type { UnusualEffectView } from "@hype/contracts/unusual-effects";

import { shownWords } from "../paint/paint-look";
import { type ColouredCopy, isStill, plainColour } from "./drawn-spec";

/** A title or name tag, for the preview of the picker. */
export interface StyledCopy extends ColouredCopy {
	name: string;
	/** Registry key of a role or result title; its gradient may be a preset. */
	titleKey?: string | null;
	unusual?: UnusualEffectView | null;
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

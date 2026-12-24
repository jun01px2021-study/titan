// The moving effects of a look in the theme designer (#1835). No React.
import { type EffectItem, freshEffect } from "@hype/contracts/theme-effects";
import type { ThemeLook } from "@hype/contracts/theme-look";
import {
	THEME_EFFECTS_MAX,
	type ThemeEffect,
} from "@hype/contracts/theme-scenery";

/** Puts an effect on or takes it off. One too many replaces the oldest. */
export function toggleEffect(
	effects: readonly ThemeEffect[],
	item: EffectItem
): ThemeEffect[] {
	const rest = effects.filter(({ id }) => id !== item.id);
	return rest.length < effects.length
		? rest
		: [...rest, freshEffect(item)].slice(-THEME_EFFECTS_MAX);
}

/** The look with these effects; without any it has no list at all. */
export function withEffects(
	{ effects: _old, ...look }: ThemeLook,
	effects: ThemeEffect[]
): ThemeLook {
	return effects.length > 0 ? { ...look, effects } : look;
}

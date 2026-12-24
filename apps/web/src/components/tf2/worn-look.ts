// What a picked TF2 item has on it, by name (#1909): for the marks on its tile
// and the lines of its card.

import { KILLSTREAK_SHEENS } from "@hype/contracts/player-setting-types";
import { killstreakerName } from "@hype/contracts/tf2-creations/loadout-item";
import { spellById } from "@hype/contracts/tf2-creations/spells";
import { WEAR_NAMES } from "@hype/contracts/tf2-items/skin";

import {
	type StrangeLook,
	type Tf2Look,
	tf2Lines,
} from "@/components/items/preview/tf2-lines";

import type { KitItem } from "./loadout-kit";
import { paintCan } from "./paints";

/** The names only the item data files have. */
export interface LookNames {
	effect?: string;
	skin?: string;
}

/** A skin or an effect by its name, or by its number until that is read. */
const named = (id: number | undefined, name: string | undefined) =>
	id === undefined ? undefined : (name ?? `#${id}`);

export function wornLook(
	{
		festive,
		killstreak,
		killstreaker,
		sheen,
		skin,
		spells,
		style,
		unusual,
		wear,
	}: Omit<KitItem, "defindex">,
	names: LookNames = {},
	/** What it counts, for a Strange weapon (strangeLook). */
	strange?: StrangeLook
): Tf2Look {
	const skinName = named(skin, names.skin);
	return {
		effect: named(unusual, names.effect),
		festive,
		killstreak: Boolean(killstreak),
		killstreaker:
			killstreaker === undefined ? undefined : killstreakerName(killstreaker),
		sheen: sheen ? KILLSTREAK_SHEENS[sheen] : undefined,
		skin: skinName && wear ? `${skinName} (${WEAR_NAMES[wear]})` : skinName,
		spells: spells?.flatMap((id) => spellById(id)?.name ?? []),
		strange,
		style: style === undefined ? undefined : style + 1,
	};
}

/** The item in words, for screen readers: its name and all it has on it. */
export function wornWords(
	name: string,
	look: Tf2Look,
	paint: number | undefined
): string {
	const lines = tf2Lines(
		look,
		paint === undefined
			? null
			: { color: paint, name: paintCan(paint)?.name ?? null }
	);
	return [name, ...lines.map(({ text }) => text)].join(", ");
}

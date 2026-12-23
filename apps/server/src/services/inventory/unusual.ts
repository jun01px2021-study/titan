// Unusual items (#1449, #1722, #1727): the roll of a title, building title,
// Gravestone Message, emote, AFK sprite or custom taunt from a chest, and the
// odds the chest's contents show.
// The chance is one constant (contracts/unusual-effects.ts), so the odds and
// the roll can never disagree. The copy keeps its effect id in `unusual`.
import type { ChestUnusualOdds } from "@hype/contracts/chest-contents";
import { unusualRollEffects } from "@hype/contracts/unusual-effect-list";
import {
	UNUSUAL_TITLE_CHANCE_PCT,
	UNUSUAL_TYPE_PATTERN,
} from "@hype/contracts/unusual-effects";
import { StoreItemModel } from "@hype/db";
import { randomInt } from "@hype/db/lib/fair";

/**
 * The effect id an item from a chest comes out with, or undefined: never for
 * an item that cannot have one, else UNUSUAL_TITLE_CHANCE_PCT, every effect of
 * its type (unusualRollEffects) equally likely.
 */
export function rollUnusual(item: {
	type?: string | null;
}): number | undefined {
	const effects = unusualRollEffects(item.type);
	if (effects.length === 0 || randomInt(1, 101) > UNUSUAL_TITLE_CHANCE_PCT) {
		return;
	}
	return effects[randomInt(0, effects.length)]?.id;
}

/**
 * The odds for a chest that draws from `pools`, with how many effects the types
 * in them can have; null when nothing in them can be Unusual.
 */
export async function unusualOdds(
	pools: Record<string, unknown>[]
): Promise<ChestUnusualOdds | null> {
	const types = await StoreItemModel.distinct("type", {
		$and: [{ $or: pools }, { type: { $regex: UNUSUAL_TYPE_PATTERN } }],
	});
	const effects = new Set(types.flatMap(unusualRollEffects));
	return effects.size > 0
		? { chancePct: UNUSUAL_TITLE_CHANCE_PCT, effects: effects.size }
		: null;
}

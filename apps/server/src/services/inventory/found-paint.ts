// Painted finds (#309): a paintable item from a chest sometimes comes out in a
// colour of its own, the same `paint` a Paint Can puts on a copy. Only an
// opened chest makes one; the shop sells every item in its own colours.
// The chance is one constant (contracts/item-paint.ts), so the odds a chest
// shows and the roll can never disagree.
import {
	FOUND_PAINT_CHANCE_PCT,
	FOUND_PAINT_HUES,
	foundPaint,
	type ItemPaint,
	isPaintableItemType,
} from "@hype/contracts/item-paint";
import { StoreItemModel } from "@hype/db";
import { randomInt } from "@hype/db/lib/fair";

/**
 * The paint an item from a chest comes out with, or undefined: never for an
 * item that takes no paint and never for a Titanium one, else
 * FOUND_PAINT_CHANCE_PCT, every hue equally likely.
 */
export function rollPaint(item: {
	quality?: string | null;
	type?: string | null;
}): ItemPaint | undefined {
	if (
		!isPaintableItemType(item.type) ||
		item.quality === "Titanium" ||
		randomInt(1, 101) > FOUND_PAINT_CHANCE_PCT
	) {
		return;
	}
	return foundPaint(randomInt(0, FOUND_PAINT_HUES));
}

/** The chance for a chest that draws from `pools`; null when nothing in them takes paint. */
export async function paintedChance(
	pools: Record<string, unknown>[]
): Promise<number | null> {
	const types: string[] = await StoreItemModel.distinct("type", {
		$and: [{ $or: pools }, { quality: { $ne: "Titanium" } }],
	});
	return types.some(isPaintableItemType) ? FOUND_PAINT_CHANCE_PCT : null;
}

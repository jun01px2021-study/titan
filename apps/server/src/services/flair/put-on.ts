// The write that puts one single piece on, shared by the player's own equip
// (./flair.ts) and a design of their own (./pieces/pieces.ts). While a theme
// covers its kind, the piece goes on top of it (`flair.themeOver`, #1616).
import { isThemeCover } from "@hype/contracts/flair-catalog";
import type { FlairKind } from "@hype/contracts/flair-item";
import { OWN_THEME_ID } from "@hype/contracts/theme-look";
import { type mongoose, ProfileModel } from "@hype/db";

/**
 * Matches the player only while a theme that covers `kind` shows (themeCovers
 * in the catalogue; ./ref.ts, wornFlair).
 */
export const covered = (steamId: string, kind: FlairKind, now: Date) => {
	const own = { "flair.theme": OWN_THEME_ID, plusUntil: { $gt: now } };
	return kind === "effect"
		? {
				$or: [{ "flair.theme": { $exists: true, $ne: OWN_THEME_ID } }, own],
				steamId,
			}
		: { ...own, steamId };
};

/** The write that wears one item. */
export interface WearUpdate {
	$set: Record<string, unknown>;
	$unset?: Record<string, number>;
}

/** Writes `update`, which wears an item of `kind`; under a theme on top of it. */
export async function writeWorn(
	steamId: string,
	kind: FlairKind,
	update: WearUpdate,
	{ now, session }: { now: Date; session?: mongoose.ClientSession }
): Promise<void> {
	if (isThemeCover(kind)) {
		const { matchedCount } = await ProfileModel.updateOne(
			covered(steamId, kind, now),
			{ ...update, $addToSet: { "flair.themeOver": kind } },
			{ session }
		);
		if (matchedCount > 0) {
			return;
		}
	}
	await ProfileModel.updateOne({ steamId }, update, { session });
}

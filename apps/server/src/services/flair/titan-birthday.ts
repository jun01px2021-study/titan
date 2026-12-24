// Titan birthday hats (`@hype/contracts/flair-titan-birthday`): Titan was
// founded on 10 November 2015, and every year from that day, for the
// birthday week (TITAN_BIRTHDAY_DAYS, UTC), every player gets that year's
// Titan hat, kept for good. Event items, so pickers list them only to their
// owners: before the week nobody sees next year's hat.
//
// Two ways in, both through `giveTitanHatNow`: opening your flair during the
// week (getMyFlair, ./flair.ts) and the birthday email (services/email/
// titan-birthday.ts), which gives the hat before it says so. Once per player
// and year (the unique (steamId, itemId) index ends two calls at once with
// one row), source "titan-birthday".
import {
	titanBirthdayNow,
	titanHatFor,
} from "@hype/contracts/flair-titan-birthday";
import { FlairUnlockModel } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";

export const TITAN_BIRTHDAY_SOURCE = "titan-birthday";

/**
 * Give the player the Titan hat of `year` if they don't have it yet. Returns
 * the item id when the player owns it after the call, null when the year has
 * no hat (or there is no player).
 */
export async function giveTitanHat(
	steamId: string,
	year: number,
	now: Date = new Date()
): Promise<{ itemId: string; isNew: boolean } | null> {
	const itemId = titanHatFor(year);
	if (!(steamId && itemId)) {
		return null;
	}
	try {
		const res = await FlairUnlockModel.updateOne(
			{ itemId, steamId },
			{ $setOnInsert: { createdAt: now, source: TITAN_BIRTHDAY_SOURCE } },
			{ upsert: true }
		);
		return { isNew: res.upsertedCount > 0, itemId };
	} catch (error) {
		if (isDuplicateKeyError(error)) {
			return { isNew: false, itemId };
		}
		throw error;
	}
}

/**
 * During Titan's birthday week, the week's hat for a player who does not own
 * it yet; outside the week (or when `owned` has it) nothing, with no write.
 * Returns the ids given now (none for a hat the player had and deleted).
 */
export async function giveTitanHatNow(
	steamId: string,
	owned: ReadonlySet<string>,
	now: Date = new Date()
): Promise<string[]> {
	const week = titanBirthdayNow(now.getTime());
	const itemId = week ? titanHatFor(week.year) : null;
	if (!(week && itemId) || owned.has(itemId)) {
		return [];
	}
	const given = await giveTitanHat(steamId, week.year, now);
	return given?.isNew ? [given.itemId] : [];
}

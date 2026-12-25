// The Titan+ loyalty tier a player's profile shows (#534): the crest they
// reached on the Plus page's ladder, worn while their Titan+ runs. Only the
// tier leaves the server, never the months or what was paid.
import { type PlusTierId, plusTierFor } from "@hype/contracts/plus-tiers";

import { isPlusActive } from "../core/badges";
import { cached } from "../stats/cache";
import { plusLoyalty } from "./plus-loyalty";
import type { ObjectId } from "./types";

/** A tier moves at most once a month; the count behind it is eight reads. */
const TIER_TTL_MS = 10 * 60_000;

/**
 * The tier to show, or null: no Titan+ now, or the first month is not done.
 * The end date is in the cache key, so a renewal, a gift or a refund shows
 * at once. A failed read leaves the crest out, never the profile.
 */
export async function profilePlusTier(
	userId: ObjectId,
	plusUntil: Date | null | undefined
): Promise<PlusTierId | null> {
	if (!(plusUntil && isPlusActive(plusUntil))) {
		return null;
	}
	try {
		const { months } = await cached(
			`commerce:plus-tier:${String(userId)}:${plusUntil.getTime()}`,
			TIER_TTL_MS,
			() => plusLoyalty(userId, plusUntil)
		);
		return plusTierFor(months)?.id ?? null;
	} catch {
		return null;
	}
}

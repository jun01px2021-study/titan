// Store domain: the Buddy Bond (#935), a consumable for the user and one
// teammate: until the map ends both earn more XP while they are close to each
// other. The item is a plain `store.consume`; titan-consumables (buddy.sp) knows
// who was picked and where the two are, and reports only that. The server owns
// the percentage and how long it counts. Re-exported by domains/store.ts.
import { z } from "zod";
import { EventId, SteamId64 } from "../../common";
import { defineEvent } from "../../registry";

export const BUDDY_BOND_FUNCTION = "Item_BuddyBond";

/** One report of `near` counts this long; the plugin repeats it every 60 s. */
export const BUDDY_BOND_NEAR_SECONDS = 90;

/** A bond ends with the map, and at the latest this long after the consume. */
export const BUDDY_BOND_MAX_SECONDS = 10_800;

export const StoreBuddyPayload = z.object({
	/** The teammate the player picked. */
	buddySteamId: SteamId64,
	/** The player's `store.consume` of the Buddy Bond. */
	consumeEventId: EventId,
	/** Both alive, on one team and within 1000 units of each other. */
	near: z.boolean(),
});
export type StoreBuddyPayload = z.infer<typeof StoreBuddyPayload>;

export const StoreBuddyResult = z.object({
	near: z.boolean(),
});
export type StoreBuddyResult = z.infer<typeof StoreBuddyResult>;

export const storeBuddy = defineEvent({
	class: "value",
	description:
		"Whether the two players of a Buddy Bond (#935) are close to each other. `consumeEventId` must be the player's own applied `store.consume` of `Item_BuddyBond`, from the same install and not refunded, and `buddySteamId` another account and the same one in every report (BUDDY_NOT_FOUND); at most 3 hours old (BUDDY_EXPIRED). With `near` both players earn 25% more XP on this server for 90 s from `occurredAt`, so the plugin repeats it every 60 s; without it the boost stops.",
	domain: "store",
	emitters: ["titan-consumables"],
	limits: { perPlayerPerMinute: 10, perServerPerMinute: 120 },
	payload: StoreBuddyPayload,
	referencedPlayers: (p) => [p.buddySteamId],
	result: StoreBuddyResult,
	type: "store.buddy",
});

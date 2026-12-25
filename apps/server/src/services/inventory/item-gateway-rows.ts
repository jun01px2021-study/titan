// The rows the item gateway (./item-gateway.ts) takes and returns, and the
// marks of a grant. The gateway exports the types, import them from there.
import type { ItemPaint } from "@hype/contracts/item-paint";
import type { PetCopy } from "@hype/contracts/pets";
import type { mongoose } from "@hype/db";
import type { KeptWeapon } from "@hype/game-contract";

import type { NewBountyHead } from "../bounty-heads/view";
import type { StoredItemOrigin } from "./item-origin";

type ObjectId = mongoose.Types.ObjectId;

export interface ItemOwner {
	steamId: string;
	userId: string | ObjectId;
}

/** An inventory row as the gateway reads it. */
export interface InventoryRowLean {
	_id: ObjectId;
	createdAt?: Date;
	favourite?: boolean;
	/** Bought with real money or new gems: the end of its hold (#483). */
	heldUntil?: Date | null;
	itemId: ObjectId;
	legacyId?: number | string | null;
	loadoutSlot?: number | null;
	/** From a repeat set crate: the shop does not buy it (#2038). */
	noResale?: boolean | null;
	/** Gift, giveaway prize or staff grant (#1053), carried with the copy. */
	origin?: StoredItemOrigin | null;
	paidPrice?: number | null;
	quantity?: number;
	serial?: number | null;
	/** A Shiny copy (#313), carried with the copy. */
	shiny?: boolean | null;
	steamId?: string | null;
	/** The styles its owner turned on (#1678), carried with the copy. */
	styles?: string[] | null;
	/** The effect id of an Unusual title (#1449), carried with the copy. */
	unusual?: number | null;
	userId: ObjectId;
	/** A weapon kept from an MvM robot, giant or Legend (#1348), carried with the copy. */
	weapon?: KeptWeapon | null;
}

/** What a grant itself says about its copies, written on every row of it. */
export interface CopyMarks {
	/** Whose head a Bounty Head is (#52). */
	bountyHead?: NewBountyHead;
	/** From a repeat set crate: the shop does not buy it (#2038). */
	noResale?: boolean;
	/** Credits (cents) paid per unit in the shop; caps the 60% buy-back. */
	paidPrice?: number;
	/** The paint a found copy comes with (#309). */
	paint?: ItemPaint;
	/** The pet the copy is (#1608); only for one copy. */
	pet?: PetCopy;
	/** The effect id of an Unusual title (#1449). */
	unusual?: number;
}

/** The marks that are set, for the new row. */
export const ownMarks = ({
	bountyHead,
	noResale,
	paidPrice,
	paint,
	pet,
	unusual,
}: CopyMarks) => ({
	...(bountyHead ? { bountyHead } : {}),
	// The price limits the buy-back, so 0 goes with it.
	...(noResale ? { noResale, paidPrice: 0 } : {}),
	...(noResale || paidPrice === undefined ? {} : { paidPrice }),
	...(paint ? { paint: { ...paint, at: new Date() } } : {}),
	...(pet ? { pet } : {}),
	...(unusual === undefined ? {} : { unusual }),
});

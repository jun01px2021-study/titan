// Buying a look with coloured gems (#184). Each colour has a fixed list
// (@hype/contracts/coloured-gem-rules), nothing random. The debit, the unlock
// and the copy in the inventory are one transaction, as for a look bought with
// credits (../flair/buy.ts); a retry with the same Idempotency-Key answers the
// first purchase again. The copy counts as earned with a price of 0, so it
// can't be traded, sold or refunded into anything.

import { plainText } from "@hype/contracts/colour-codes";
import {
	COLOURED_GEMS,
	colouredGemOffer,
	type GemColour,
} from "@hype/contracts/coloured-gem-rules";
import type {
	ColouredGemSpend,
	ColouredGemSpendInput,
} from "@hype/contracts/coloured-gems";
import { DomainError } from "@hype/contracts/errors";
import { findFlairItem } from "@hype/contracts/flair-catalog";
import { FlairUnlockModel, mongoose, ProfileModel } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { grantEarnedItem } from "../flair/earn";
import { FlairError, flairAlreadyOwned, flairNotFound } from "../flair/errors";
import { ownsFlair } from "../flair/ownership";
import { itemiseEarnedFlair } from "../inventory/site-unlocks";

import { type GemHolder, payWithColour } from "./wallet";

interface Offer {
	colour: GemColour;
	price: number;
}

/** The first answer again for the same request, or null: not owned yet. */
async function settleExisting(
	{ id, steamId }: GemHolder,
	itemId: string,
	{ colour, price }: Offer,
	requestId: string
): Promise<ColouredGemSpend | null> {
	const bought = await FlairUnlockModel.exists({ itemId, requestId, steamId });
	if (bought) {
		const { currency } = COLOURED_GEMS[colour];
		const profile = await ProfileModel.findOne(
			{ userId: new mongoose.Types.ObjectId(id) },
			{ [currency]: 1 }
		).lean<Record<string, number | undefined>>();
		return { balance: profile?.[currency] ?? 0, colour, itemId, price };
	}
	if (await ownsFlair(steamId, itemId)) {
		throw flairAlreadyOwned();
	}
	return null;
}

/**
 * POST /api/commerce/coloured-gems/spend. An item no colour buys: 404. A price
 * that is not today's: 409 PRICE_CHANGED. Owned already: 409. Too few gems:
 * 409. Nothing is written on any refusal.
 */
export async function spendColouredGems(
	holder: GemHolder,
	{ itemId, price }: ColouredGemSpendInput,
	requestId: string
): Promise<ColouredGemSpend> {
	const { steamId } = holder;
	const item = findFlairItem(itemId);
	const offer = colouredGemOffer(itemId);
	if (!(item && offer)) {
		throw flairNotFound(itemId);
	}
	if (offer.price !== price) {
		throw new DomainError(
			409,
			"PRICE_CHANGED",
			`This look costs ${offer.price} ${offer.colour} gems now.`
		);
	}
	const settled = await settleExisting(holder, itemId, offer, requestId);
	if (settled) {
		return settled;
	}
	// A look the player has earned by its goal and not collected is free.
	if (await grantEarnedItem(steamId, item)) {
		throw flairAlreadyOwned();
	}
	const userId = new mongoose.Types.ObjectId(holder.id);
	const { currency } = COLOURED_GEMS[offer.colour];
	try {
		return await withTransaction(async (session) => {
			if (await ownsFlair(steamId, itemId, session)) {
				throw flairAlreadyOwned();
			}
			// The unlock of a copy since deleted makes room for this one.
			await FlairUnlockModel.deleteOne(
				{ itemId, itemisedAt: { $ne: null }, steamId },
				{ session }
			);
			const unlockId = new mongoose.Types.ObjectId();
			const balances = await payWithColour(
				userId,
				offer.colour,
				{ [currency]: -price },
				{
					meta: { itemId, name: plainText(item.name), requestId },
					reason: "coloured-gems.spend",
					ref: { id: unlockId, type: "FlairUnlock" },
					session,
				}
			);
			await FlairUnlockModel.create(
				[{ _id: unlockId, itemId, requestId, source: "colouredGems", steamId }],
				{ session }
			);
			await itemiseEarnedFlair({ steamId, userId }, itemId, session);
			return {
				balance: balances[currency],
				colour: offer.colour,
				itemId,
				price,
			};
		});
	} catch (error) {
		// Two purchases at once: the other one has it now. The same request
		// answers what that one bought; another one hears it is owned.
		if (
			isDuplicateKeyError(error) ||
			(error instanceof FlairError && error.code === "FLAIR_ALREADY_OWNED")
		) {
			const again = await settleExisting(holder, itemId, offer, requestId);
			if (again) {
				return again;
			}
		}
		throw error;
	}
}

// Who gets a gift card that was paid for (./polar).
import { transferBlocked } from "../market/transfer-guard";
import { eitherBlocked } from "../social/block-checks";
import type { ClientSession, ObjectId } from "./types";
import type { CommerceProfile } from "./users";

/**
 * The player picked at the checkout, or null for the buyer. When the card may
 * not reach that player any more (a ban or a block since the checkout) the
 * buyer gets the code instead: it is paid for.
 */
export async function giftCardRecipient(
	buyer: CommerceProfile,
	intent: { recipientId?: ObjectId | null | undefined } | null,
	session: ClientSession
): Promise<string | null> {
	if (!intent?.recipientId) {
		return null;
	}
	const recipientId = String(intent.recipientId);
	const stopped = await transferBlocked(
		[{ steamId: buyer.steamId, userId: buyer.userId }, { userId: recipientId }],
		new Date(),
		session
	);
	const blocked =
		stopped.some(Boolean) || (await eitherBlocked(buyer.userId, recipientId));
	return blocked ? null : recipientId;
}

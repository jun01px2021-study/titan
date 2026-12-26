// Many lines of the cart changed in one request (#2123): a player who took 40
// different items out sent 40 requests and ran into the limit.
import type { CartChanges, CartChangesResult } from "@hype/contracts/commerce";
import { CartItemModel, mongoose } from "@hype/db";

import { setCartQuantity } from "./cart";
import { CommerceError } from "./errors";
import type { ObjectId } from "./types";

/**
 * The cart holds exactly these amounts; 0 takes an item out, also one that is
 * no longer sold or already gone. A line that is refused stays as it was and
 * does not hold up the others.
 */
export async function setCartQuantities(
	userId: ObjectId | string,
	changes: CartChanges
): Promise<CartChangesResult["refused"]> {
	const wanted = new Map(
		changes.map(({ itemId, quantity }) => [itemId.toLowerCase(), quantity])
	);
	const idsOf = (taken: boolean) =>
		[...wanted]
			.filter(([, quantity]) => (quantity === 0) === taken)
			.map(([itemId]) => new mongoose.Types.ObjectId(itemId));
	const out = idsOf(true);
	if (out.length > 0) {
		await CartItemModel.deleteMany({ itemId: { $in: out }, userId });
	}
	const kept = idsOf(false);
	if (kept.length === 0) {
		return [];
	}
	const rows = await CartItemModel.find(
		{ itemId: { $in: kept }, userId },
		"itemId"
	).lean<{ itemId: ObjectId }[]>();
	const more = new Map(
		kept.map((id) => [String(id), wanted.get(String(id)) ?? 0])
	);
	for (const { itemId } of rows) {
		more.set(String(itemId), (more.get(String(itemId)) ?? 0) - 1);
	}
	const refused: CartChangesResult["refused"] = [];
	// Fewer first: that makes the room the others need in a full cart.
	for (const [itemId] of [...more].sort((a, b) => a[1] - b[1])) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: each one counts the cart the last one left
			await setCartQuantity(userId, itemId, wanted.get(itemId) ?? 0);
		} catch (error) {
			if (!(error instanceof CommerceError)) {
				throw error;
			}
			refused.push({ code: error.code, itemId, message: error.message });
		}
	}
	return refused;
}

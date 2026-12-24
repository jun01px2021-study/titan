// A purchase that counts for a creator (#538). ./purchase calls it inside the
// purchase's own transaction: the sale row commits with the purchase or not
// at all, and it is unique by purchase, so a retry never counts twice. No
// shared document is written here, so buyers never wait for each other. The
// credits come later, from ./creator-credits.
import {
	CreatorCodeModel,
	CreatorCodeSaleModel,
	CreatorCodeSupportModel,
} from "@hype/db";

import { creditsHeldUntil } from "../welcome-boost/hold";
import { SELL_GEM_CREDIT_CENTS } from "./constants";
import type { PurchaseKind } from "./purchase";
import type { ClientSession, ObjectId } from "./types";

/**
 * Purchases that do not count: a gift card is money that is spent later (and
 * counts then), and a Supply Store order can still be cancelled for a refund.
 */
const NOT_COUNTED: ReadonlySet<PurchaseKind> = new Set(["giftcard", "supply"]);

export interface CreatorSale {
	buyerId: ObjectId;
	currency: "credits" | "gems";
	kind: PurchaseKind;
	purchaseId: ObjectId;
	/** Credits in cents, or gems. */
	total: number;
}

/** What a sale is worth in credits (cents). Gems count at the sell rate. */
export const saleCents = (
	sale: Pick<CreatorSale, "currency" | "total">
): number =>
	sale.currency === "gems" ? sale.total * SELL_GEM_CREDIT_CENTS : sale.total;

/** Write the sale row when the buyer named a creator whose code is on. */
export async function recordCreatorSale(
	sale: CreatorSale,
	session: ClientSession
): Promise<void> {
	const baseCents = saleCents(sale);
	if (baseCents <= 0 || NOT_COUNTED.has(sale.kind)) {
		return;
	}
	const support = await CreatorCodeSupportModel.findOne(
		{ userId: sale.buyerId },
		{ codeId: 1 },
		{ session }
	).lean<{ codeId: ObjectId }>();
	if (!support) {
		return;
	}
	const code = await CreatorCodeModel.findOne(
		{ _id: support.codeId, disabledAt: null },
		{ percent: 1, userId: 1 },
		{ session }
	).lean<{ percent: number; userId: ObjectId }>();
	if (!code || String(code.userId) === String(sale.buyerId)) {
		return;
	}
	const creditCents = Math.floor((baseCents * code.percent) / 100);
	if (creditCents <= 0) {
		return;
	}
	// A new account cannot give its starting credits away yet
	// (../welcome-boost/hold). Its purchases count for nobody until then, so
	// fresh accounts cannot feed a creator through the shop either.
	const [heldUntil] = await creditsHeldUntil(
		[{ userId: sale.buyerId }],
		new Date(),
		session
	);
	if (heldUntil) {
		return;
	}
	await CreatorCodeSaleModel.create(
		[
			{
				baseCents,
				buyerId: sale.buyerId,
				codeId: support.codeId,
				creditCents,
				percent: code.percent,
				purchaseId: sale.purchaseId,
				userId: code.userId,
			},
		],
		{ session }
	);
}

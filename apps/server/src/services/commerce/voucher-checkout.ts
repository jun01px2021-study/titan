// Paying a cart with a voucher (#202). Both steps run inside the purchase
// transaction (./purchase.ts): the voucher is used up in the same commit that
// charges the buyer, so a purchase that fails keeps it, and a repeated request
// gives back the first purchase and uses nothing more.
import {
	discountedPrices,
	voucherDiscount,
} from "@hype/contracts/voucher-discount";
import { CartVoucherModel, VoucherModel, VoucherUseModel } from "@hype/db";

import { consumeAndRelease } from "../inventory";
import { NOT_BROKEN } from "../inventory/broken";
import { NOT_WRAPPED } from "../inventory/wrapped";
import type { Id, PurchaseLine } from "./purchase";
import { isOnSaleNow, payableCart } from "./sale-window";
import type { ClientSession, ObjectId } from "./types";
import {
	heldVoucher,
	type VoucherRow,
	voucherRefusal,
	voucherRule,
} from "./vouchers";

interface PaidCart {
	cartIds: ObjectId[];
	lines: PurchaseLine[];
}

/** A voucher this purchase uses up. */
export interface TakenVoucher {
	copyId: ObjectId | null;
	discount: number;
	voucher: VoucherRow;
}

const NOTHING_CHARGED = " Nothing was charged.";

const totalOf = (lines: readonly PurchaseLine[]) =>
	lines.reduce((sum, { price }) => sum + price, 0);

/** Every line is one copy. */
const copiesOf = (lines: readonly PurchaseLine[]) =>
	lines.map(({ item, price }) => ({
		itemId: String(item._id),
		price,
		quantity: 1,
	}));

/**
 * What the buyer pays now, copy by copy, with the cart's voucher taken off.
 * A voucher that counts for nothing in the cart stays in it, unused. One that
 * stopped working refuses the checkout, unless the buyer already saw the full
 * price (`expectedTotal`): then it leaves the cart and the full price is paid.
 */
export async function priceCart(
	userId: Id,
	cart: PaidCart,
	expectedTotal: number | undefined,
	session: ClientSession
): Promise<PaidCart & { taken: TakenVoucher | null }> {
	const held = await heldVoucher(userId, session);
	if (!held) {
		return { ...payableCart(cart, expectedTotal), taken: null };
	}
	const { copyId, problem, voucher } = held;
	if (problem) {
		const payable = payableCart(cart, expectedTotal);
		if (expectedTotal === undefined || totalOf(payable.lines) > expectedTotal) {
			throw voucherRefusal(problem, NOTHING_CHARGED);
		}
		await CartVoucherModel.deleteOne({ userId }, { session });
		return { ...payable, taken: null };
	}
	const rule = voucherRule(voucher);
	const discountOn = (lines: readonly PurchaseLine[]) =>
		voucherDiscount(rule, copiesOf(lines));
	// The total the buyer saw had the discount off; `payableCart` compares the
	// prices before it.
	const payable = payableCart(
		cart,
		expectedTotal === undefined
			? undefined
			: expectedTotal +
					discountOn(cart.lines.filter(({ item }) => isOnSaleNow(item)))
	);
	const discount = discountOn(payable.lines);
	if (discount === 0) {
		return { ...payable, taken: null };
	}
	const prices = discountedPrices(rule, copiesOf(payable.lines), discount);
	return {
		cartIds: payable.cartIds,
		lines: payable.lines.map((line, i) => ({
			...line,
			price: prices[i] ?? line.price,
		})),
		taken: { copyId, discount, voucher },
	};
}

/** Use the voucher up for this purchase. Throws, and undoes the purchase, when it cannot. */
export async function spendVoucher(
	buyer: { steamId: string; userId: ObjectId },
	{ copyId, discount, voucher }: TakenVoucher,
	purchaseId: ObjectId,
	session: ClientSession
): Promise<void> {
	// Two purchases at once both write this row: one of them runs again and
	// sees what the other used.
	const { modifiedCount } = await VoucherModel.updateOne(
		{
			_id: voucher._id,
			endedAt: null,
			expiresAt: { $gt: new Date() },
			...(voucher.uses > 0 ? { used: { $lt: voucher.uses } } : {}),
		},
		{ $inc: { givenCents: discount, used: 1 } },
		{ session }
	);
	if (modifiedCount === 0) {
		throw voucherRefusal("expired", NOTHING_CHARGED);
	}
	await VoucherUseModel.create(
		[
			{
				byCode: voucher.itemId === null,
				discountCents: discount,
				purchaseId,
				userId: buyer.userId,
				voucherId: voucher._id,
			},
		],
		{ session }
	);
	if (copyId && voucher.itemId) {
		await consumeAndRelease(
			buyer,
			copyId,
			voucher.itemId,
			session,
			{
				event: "used",
				ref: { id: purchaseId, type: "ShopPurchase" },
				via: "voucher",
			},
			{ ...NOT_BROKEN, ...NOT_WRAPPED }
		);
	}
	await CartVoucherModel.deleteOne({ userId: buyer.userId }, { session });
}

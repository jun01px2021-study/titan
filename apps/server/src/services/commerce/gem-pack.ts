// Gems bought by card (#501): the pack a paid order gives, and what a refund
// or a lost chargeback takes back. How many gems a pack holds is the number
// `gems` in the Polar product's metadata, which only the owner can set.
import type { PolarOrder } from "@hype/auth/lib/polar-hooks";
import { LedgerEntryModel } from "@hype/db";
import { credit, debit, getBalances } from "@hype/db/lib/wallet";

import { gemsOf } from "./polar-product";
import type { ClientSession, ObjectId } from "./types";
import { type CommerceProfile, notify } from "./users";

/** Adds the pack's gems; runs in the transaction that marks the order paid. */
export async function fulfilGemPack(
	order: PolarOrder,
	profile: CommerceProfile,
	paymentOrderId: ObjectId,
	session: ClientSession
): Promise<{ gems: number }> {
	const gems = gemsOf(order.product?.metadata);
	if (!gems) {
		// Polar sends the order again until the product says what it holds.
		throw new Error("gem-pack product has no metadata.gems");
	}
	await credit(profile.userId, "gems", gems, {
		reason: "exchange.card-gems",
		ref: { id: paymentOrderId, type: "PaymentOrder" },
		session,
	});
	await notify(
		{
			message: `Your ${gems.toLocaleString("en-US")} gems are in your balance.`,
			payload: { href: "/bank", paymentOrderId: String(paymentOrderId) },
			recipientId: profile.userId,
			title: "Gems Delivered",
			type: "gempack.delivered",
		},
		session
	);
	return { gems };
}

interface GemPayment {
	_id: ObjectId;
	fulfilment?: Record<string, unknown>;
	userId: ObjectId;
}

/**
 * Takes the pack's gems back, down to a zero balance. Gems that were already
 * spent cannot be taken: they are written to the ledger as owed (a zero-change
 * line, as for a reversed Steam trade) and returned, so staff are told.
 */
export async function revertGemPack(
	payment: GemPayment,
	session: ClientSession
): Promise<Record<string, unknown> | null> {
	const gems = payment.fulfilment?.gems;
	if (typeof gems !== "number" || gems <= 0) {
		return null;
	}
	const balances = await getBalances(payment.userId, session);
	const balance = balances?.gems ?? 0;
	const taken = Math.min(gems, balance);
	const owed = gems - taken;
	if (taken > 0) {
		await debit(payment.userId, "gems", taken, {
			reason: "exchange.card-refunded",
			ref: { id: payment._id, type: "PaymentOrder" },
			session,
		});
	}
	if (owed === 0) {
		return null;
	}
	await LedgerEntryModel.create(
		[
			{
				balanceAfter: balance - taken,
				currency: "gems",
				delta: 0,
				meta: { owed },
				reason: "exchange.card-refunded-owed",
				refId: String(payment._id),
				refType: "PaymentOrder",
				userId: payment.userId,
			},
		],
		{ session }
	);
	return { gems, owed, taken, type: "gems.spent" };
}

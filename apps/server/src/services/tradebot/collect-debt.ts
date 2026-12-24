// Gems that come back from a withdrawal pay what the player still owes first
// (./owed.ts). Else a payment that was taken back would give its gems a second
// time: once with the withdrawal, and once with its refund.
import { mongoose } from "@hype/db";
import { debit } from "@hype/db/lib/wallet";

import type { ClientSession, ObjectId } from "../commerce/types";
import { DEBT_PAID_REASON, openDebts } from "./owed";

/**
 * Take open gem debts of this player out of `returned` gems, which are in the
 * wallet already. Returns how many were taken. The row names the debts it pays
 * and how much of each, so a rest stays open.
 */
export async function collectDebt(
	userId: string | ObjectId,
	returned: number,
	session: ClientSession
): Promise<number> {
	const debts = await openDebts(
		[new mongoose.Types.ObjectId(String(userId))],
		session
	);
	const paid: { amount: number; id: string }[] = [];
	let left = returned;
	for (const debt of debts) {
		const amount = Math.min(left, debt.amount);
		if (debt.currency === "gems" && amount > 0) {
			paid.push({ amount, id: debt.id });
			left -= amount;
		}
	}
	const taken = returned - left;
	if (taken > 0) {
		await debit(userId, "gems", taken, {
			meta: { debts: paid },
			reason: DEBT_PAID_REASON,
			session,
		});
	}
	return taken;
}

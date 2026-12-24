// Clearing what a player still owes (./owed.ts), for example after they paid it
// back another way. No code collects a debt, so without this it would block the
// player's withdrawals for good.
import { LedgerEntryModel, mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { getBalances } from "@hype/db/lib/wallet";

import { logStaffAction, type StaffActor } from "../admin/logs";
import { TradebotError } from "./errors";
import { type DebtCurrency, openDebts } from "./owed";
import { conflict } from "./payout-order";

/**
 * Root clears everything the player owes in one currency right now. The wallet
 * stays as it is. The row names the debts it clears, so one that is written
 * down later counts again, and clearing the same ones twice changes nothing.
 */
export async function settleDebt(
	input: { currency: DebtCurrency; reason: string; userId: string },
	actor: StaffActor
): Promise<{ settled: number }> {
	const { currency, reason: note } = input;
	const userId = new mongoose.Types.ObjectId(input.userId);
	if (String(actor.id) === String(userId)) {
		throw new TradebotError(
			403,
			"DEBT_OWN",
			"You cannot clear what you owe yourself"
		);
	}
	return await withTransaction(async (session) => {
		const debts = (await openDebts([userId], session)).filter(
			(debt) => debt.currency === currency
		);
		if (debts.length === 0) {
			throw conflict("NOTHING_OWED", `This player owes no ${currency}`);
		}
		const settled = debts.reduce((sum, debt) => sum + debt.amount, 0);
		const balances = await getBalances(userId, session);
		await LedgerEntryModel.create(
			[
				{
					balanceAfter: balances?.[currency] ?? 0,
					currency,
					delta: 0,
					meta: {
						by: String(actor.id),
						entries: debts.map((debt) => debt.id),
						settled,
					},
					reason: "exchange.owed-settled",
					userId,
				},
			],
			{ session }
		);
		await logStaffAction(
			actor,
			`cleared a debt of ${settled} ${currency === "credits" ? "credit cents" : "gems"} of user ${String(userId)}, reason: ${note}`,
			{ session }
		);
		return { settled };
	});
}

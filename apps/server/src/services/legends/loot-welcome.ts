// A new player's extra credits (#1716) on legend loot: the amounts are raised
// before the drops are granted, so the wallet, the loot row and the message
// all say the same.
import type { mongoose } from "@hype/db";

import { activeWelcomeBoost } from "../welcome-boost/active";
import { currencyName, type LootDrop } from "./loot-items";

/** Raises the credits in `drops`, in place, while the player has the boost. */
export async function addWelcomeCredits(
	drops: LootDrop[],
	userId: mongoose.Types.ObjectId,
	at: Date,
	session: mongoose.ClientSession
): Promise<void> {
	const paid = drops.filter((d) => d.kind === "credits" && d.amount);
	if (paid.length === 0) {
		return;
	}
	const pct = (await activeWelcomeBoost(userId, at, session))?.creditPct ?? 0;
	if (pct === 0) {
		return;
	}
	for (const drop of paid) {
		const base = drop.amount ?? 0;
		drop.amount = base + Math.floor((base * pct) / 100);
		drop.name = currencyName("credits", drop.amount);
	}
}

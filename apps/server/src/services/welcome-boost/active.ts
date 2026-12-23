// The welcome boost a player has at a moment (#1716).
import type { WelcomeBoostKind } from "@hype/contracts/welcome-boost";
import { type mongoose, WelcomeBoostModel } from "@hype/db";

export interface ActiveWelcomeBoost {
	kind: WelcomeBoostKind;
	/** Extra XP in percent. */
	pct: number;
	until: Date;
}

/** From the join that gave it up to, not including, its end. */
export async function activeWelcomeBoost(
	userId: mongoose.Types.ObjectId | string,
	at = new Date(),
	session?: mongoose.ClientSession
): Promise<ActiveWelcomeBoost | null> {
	const row = await WelcomeBoostModel.findOne(
		{ endsAt: { $gt: at }, startsAt: { $lte: at }, userId },
		{ endsAt: 1, kind: 1, pct: 1 },
		{ session }
	).lean<{ endsAt: Date; kind: WelcomeBoostKind; pct: number }>();
	return row ? { kind: row.kind, pct: row.pct, until: row.endsAt } : null;
}

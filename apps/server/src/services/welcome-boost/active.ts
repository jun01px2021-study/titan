// The welcome boost a player has at a moment (#1716).
import type { WelcomeBoostKind } from "@hype/contracts/welcome-boost";
import { type mongoose, WelcomeBoostModel } from "@hype/db";

export interface ActiveWelcomeBoost {
	/** Extra credits for playing in percent. */
	creditPct: number;
	/** Credits cannot be sent or traded until `until` (./hold.ts). */
	creditsLocked: boolean;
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
		{ creditPct: 1, endsAt: 1, kind: 1, pct: 1, startCents: 1 },
		{ session }
	).lean<{
		creditPct?: number;
		endsAt: Date;
		kind: WelcomeBoostKind;
		pct: number;
		startCents?: number;
	}>();
	return row
		? {
				creditPct: row.creditPct ?? 0,
				creditsLocked: row.kind === "new" && (row.startCents ?? 0) > 0,
				kind: row.kind,
				pct: row.pct,
				until: row.endsAt,
			}
		: null;
}

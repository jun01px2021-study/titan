// Pays rewards inside the caller's transaction: gems through the wallet
// ledger, XP through the XP ledger, items through the inventory's
// `grantItems` with their history.
import type { Reward } from "@hype/contracts/daily-games/types";
import { mongoose } from "@hype/db";
import { applyDeltas } from "@hype/db/lib/wallet";

import { grantProfileXp } from "../core/grant-xp";
import { grantItems } from "../inventory/items";
import type { DailyPlayer, ObjectId, Session } from "./account";
import { DailyGamesError } from "./errors";

/** What the rows in the ledgers and the item history point at. */
export interface PayLine {
	meta: Record<string, unknown>;
	reason: "daily-games.play" | "daily-games.week";
	ref: { id: ObjectId; type: "DailyGamePlay" | "DailyGamesAccount" };
}

async function payOne(
	player: DailyPlayer,
	reward: Reward,
	line: PayLine,
	session: Session
): Promise<Reward> {
	if (reward.kind === "gems") {
		await applyDeltas(
			player.userId,
			{ gems: reward.amount },
			{ ...line, session }
		);
		return reward;
	}
	if (reward.kind === "xp") {
		const added = await grantProfileXp(
			new mongoose.Types.ObjectId(player.userId),
			reward.amount,
			line,
			session
		);
		if (added === null) {
			throw new DailyGamesError("PROFILE_NOT_FOUND");
		}
		return { amount: added, kind: "xp" };
	}
	const [copyId] = await grantItems(player, reward.item.id, 1, session, {
		cause: {
			activity: "daily-games",
			earned: { kind: "daily-games" },
			origin: "reward",
			ref: line.ref,
		},
		// Free, like the farm's drops: no credits when it is sold back.
		paidPrice: 0,
	});
	return copyId
		? { item: { ...reward.item, copyId: String(copyId) }, kind: "item" }
		: reward;
}

/**
 * Pays `rewards` and returns them as they were paid: the XP includes the
 * player's rebirth boost, and an item names the copy it became (#2058).
 */
export async function payRewards(
	player: DailyPlayer,
	rewards: readonly Reward[],
	line: PayLine,
	session: Session
): Promise<Reward[]> {
	const paid: Reward[] = [];
	for (const reward of rewards) {
		// biome-ignore lint/performance/noAwaitInLoops: one session, one write at a time
		paid.push(await payOne(player, reward, line, session));
	}
	return paid;
}

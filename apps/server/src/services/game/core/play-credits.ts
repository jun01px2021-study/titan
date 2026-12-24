// Credits a player earns by playing (#1716): the rebirth bonus, and the extra
// credits of a new player's welcome boost. Only the kernel asks this, for the
// reasons below. Never for trades, sales, gifts, the Bank, the arcade, gems
// turned into credits or the starting credits themselves. Legend loot is
// raised before it is granted (../../legends/loot-welcome.ts).
import { rebirthCents } from "@hype/contracts/rebirth-perks";

import { activeWelcomeBoost } from "../../welcome-boost/active";
import type { EventCtx } from "./registry";
import type { ObjectId } from "./types";

/** Kernel reasons that pay credits for playing on the game servers. */
const PLAY_REASONS: ReadonlySet<string> = new Set([
	"challenges.completed",
	"challenges.quick.win",
	"challenges.setCompleted",
	"contracts.turnIn",
	"levelUp",
	"quests.completed",
]);

/** A level reached by an arcade play or the farm is not earned on a server. */
const ARCADE_EVENT = /^(?:site\.arcade|farm)\./u;

/** Extra credits in percent for this grant, 0 without a boost. */
export async function welcomeCreditPct(
	ctx: Pick<EventCtx, "occurredAt" | "session" | "type">,
	userId: ObjectId,
	reason: string
): Promise<number> {
	if (!PLAY_REASONS.has(reason) || ARCADE_EVENT.test(ctx.type)) {
		return 0;
	}
	const boost = await activeWelcomeBoost(userId, ctx.occurredAt, ctx.session);
	return boost?.creditPct ?? 0;
}

/** `cents` as `user` gets them: both bonuses are of the base, not of each other. */
export const playCents = (
	cents: number,
	user: { rebirths: number; welcomePct: number },
	reason: string
): number =>
	rebirthCents(cents, user.rebirths, reason) +
	Math.floor((cents * user.welcomePct) / 100);

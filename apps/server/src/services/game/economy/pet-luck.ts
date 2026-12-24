// The luck perk of a worn pet (#1608): when the 20-minute play timer drops
// nothing, a pet with 5 % luck gives a second roll in 1 of 20 cases. The odds
// of a roll and the hourly cap stay the same.
import { randomInt } from "@hype/db/lib/fair";

import type { EventCtx } from "../core/registry";
import { type TimerRoll, timerRoll } from "./loot-rolls";
import { petTenths } from "./pet-perks";

/** Does a pet with this much luck (tenths of a percent) get the second roll? */
export const isLucky = (tenths: number, roll = randomInt): boolean =>
	tenths > 0 && roll(0, 1000) < tenths;

/** The play timer's roll of the acting player. */
export async function luckyTimerRoll(
	ctx: EventCtx,
	weekend: boolean,
	roll = randomInt
): Promise<TimerRoll> {
	const first = timerRoll(weekend, roll);
	if (first) {
		return first;
	}
	const luck = await petTenths(ctx, ctx.userId, "luck");
	return isLucky(luck, roll) ? timerRoll(weekend, roll) : null;
}

// Smelting: ore for credits and a little XP. One transaction takes the ore,
// raises the weekly cap every arcade game shares, writes the wallet line and
// the row it points at, so a player is paid once or not at all.
//
// Paid once: a repeated request gets the stored answer (lib/idempotency.ts),
// and two different requests at the same moment both name the bars the player
// saw smelted. The first one moves that number, so the second is refused.

import { farmDay, farmWeeklyPay } from "@hype/contracts/farm-catalog";
import type { MineSmeltResult } from "@hype/contracts/mine";
import { MINE_RULES, mineBarPrice } from "@hype/contracts/mine-rules";
import { MineSmeltModel } from "@hype/db";
import { applyDeltas } from "@hype/db/lib/wallet";

import { grantArcadePlay } from "../arcade/play-reward";
import { claimWeeklyCredits, paidThisWeek } from "../farm/weekly-pay";
import { MINE_ERRORS } from "./errors";
import { type MineOptions, mineTx } from "./mine";
import { barsToday, mineState, saveMine } from "./store";

/**
 * Smelts up to `bars` bars (ledger reason `mine.smelt`). Near the weekly cap it
 * smelts only the bars the cap still pays for, the last one maybe in part; the
 * rest of the ore stays in the mine.
 */
export const smeltOre = (
	userId: string,
	order: { bars: number; from: number },
	options: MineOptions = {}
): Promise<MineSmeltResult> =>
	mineTx(userId, options, async (ctx, mine, stored) => {
		const { now, session } = ctx;
		const from = barsToday(mine, now);
		if (from >= MINE_RULES.barsPerDay) {
			throw MINE_ERRORS.dayFull();
		}
		if (from !== order.from) {
			throw MINE_ERRORS.changed();
		}
		const asked = Math.min(order.bars, MINE_RULES.barsPerDay - from);
		const creditsCents = farmWeeklyPay(
			await paidThisWeek(ctx.userId, now, session),
			asked * MINE_RULES.barCents
		);
		if (creditsCents === 0) {
			throw MINE_ERRORS.weekFull();
		}
		const bars = Math.ceil(creditsCents / MINE_RULES.barCents);
		const grains = mineBarPrice(from, bars);
		if (grains > mine.grains) {
			throw MINE_ERRORS.notEnoughOre();
		}
		const day = farmDay(now);
		const after = await saveMine(
			stored,
			{ ...mine, barDay: day, bars: from + bars, grains: mine.grains - grains },
			session
		);
		const claimed = await claimWeeklyCredits(
			ctx.userId,
			creditsCents,
			now,
			session
		);
		if (claimed !== creditsCents) {
			throw MINE_ERRORS.busy();
		}
		const [row] = await MineSmeltModel.create(
			[{ bars, creditsCents, day, from, grains, userId: ctx.userId }],
			{ session }
		);
		if (!row) {
			throw MINE_ERRORS.busy();
		}
		const ref = { id: row._id, type: "MineSmelt" };
		await applyDeltas(
			ctx.userId,
			{ credits: creditsCents },
			{ meta: { bars }, reason: "mine.smelt", ref, session }
		);
		const play = await grantArcadePlay(
			ctx.userId,
			{ action: "smelt", game: "mine", ref, units: bars },
			{ now, session }
		);
		return {
			bars,
			creditsCents,
			grains,
			play,
			state: await mineState(after, now, session),
		};
	});

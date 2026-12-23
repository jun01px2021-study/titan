// Healing prevented (#1002, in the #870 ledger): a heal the community stopped
// before it landed is a ledger row of kind `healPrevented`, a positive amount
// with no player (each one is the community's, not one player's). It never
// moves the bar. Every row has a unique key and is written in the same
// transaction as the step that stopped the heal (./ledger.ts writes a keyed
// row once), so a repeated or overlapping run never counts it twice:
// - a filled order: the heal it would have done had it been missed, its
//   legend's `healOnMiss` share of the bar (./fight.ts);
// - a second wind stopped by its robot order: the heal it would have done
//   then, back up to its line (./heal-tick.ts);
// - a counterattack held off by a busy day (damage over its line on a day
//   the legend was awake from the start): its full chunk (./heal-tick.ts);
// - a healer escort killed: its heal over the rest of the turn it fell in, or
//   a whole turn when it fell outside its legend's turn (./fold.ts). The
//   heals of later turns it would have done are not counted.
import {
	type LegendFall,
	legendCounterattackHeal,
	legendEscortHeal,
	legendHealConfig,
	rotationTurnAt,
} from "@hype/contracts/legends-hunt";
import { mongoose } from "@hype/db";

import { writeLegendLedger } from "./ledger";

type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

export interface PreventedHeal {
	amount: number;
	at: Date;
	/** What stopped it: the order's code, `second_wind`, `counterattack`, `escort_kill`. */
	code: string;
	/** Unique per stopped heal. */
	key: string;
}

/** One ledger row of healing prevented, once per key. False for none. */
export async function writeHealPrevented(
	bossId: Id,
	heal: PreventedHeal,
	session: Session
): Promise<boolean> {
	const amount = Math.round(heal.amount);
	if (!(amount > 0)) {
		return false;
	}
	await writeLegendLedger(
		bossId,
		[
			{
				_id: new mongoose.Types.ObjectId(),
				at: heal.at,
				code: heal.code,
				delta: amount,
				key: heal.key,
				kind: "healPrevented",
				steamId: null,
				units: 1,
				userId: null,
			},
		],
		session
	);
	return true;
}

/** A filled order stops its missed-order heal (`healOnMiss`). */
export function preventedOrderHeal(
	boss: { _id: Id; maxHealth: number; slot: number },
	order: { _id: Id; code: string },
	now: Date,
	session: Session
): Promise<boolean> {
	const share = legendHealConfig(boss.slot).healOnMiss;
	return writeHealPrevented(
		boss._id,
		{
			amount: boss.maxHealth * share,
			at: now,
			code: order.code,
			key: `${String(order._id)}:prevented`,
		},
		session
	);
}

/** The counterattack a busy day held off: its full chunk (pure). */
export function counterattackPrevented(
	slot: number,
	maxHealth: number
): number {
	return legendCounterattackHeal(legendHealConfig(slot), maxHealth, 0);
}

/**
 * What a healer escort killed at `at` would still have healed (pure): the
 * rest of its legend's turn, or one whole turn when it fell outside it.
 * `legends` tells the rotation who is still standing.
 */
export function escortPrevented(
	boss: { maxHealth: number; slot: number },
	at: Date,
	legends: readonly LegendFall[]
): number {
	const { escort } = legendHealConfig(boss.slot);
	if (!escort) {
		return 0;
	}
	const turn = rotationTurnAt(at, legends);
	const ms =
		turn.slot === boss.slot
			? turn.endsAt.getTime() - at.getTime()
			: turn.endsAt.getTime() - turn.startsAt.getTime();
	return legendEscortHeal(escort, boss.maxHealth, ms);
}

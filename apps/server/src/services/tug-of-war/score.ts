// The sums of Black vs White (#380), without the database.
import {
	TUG_SETTLE_SECONDS,
	TUG_SIDES,
	type TugSide,
	tugLeader,
	tugScore,
} from "@hype/contracts/tug-of-war-rules";
import type { Types } from "mongoose";

/**
 * XP the reward kernel gave for playing. EXP packs and the casino are written
 * by the kernel too, but nobody can buy the rope over with them.
 */
export const PLAY_XP = /^game:(?!store\.|casino\.)/;

/** The most XP time one step adds up. */
const STEP_MS = 5 * 60_000;

export interface XpRow {
	createdAt: Date;
	delta: number;
	userId: Types.ObjectId;
}

export type Teams = Record<TugSide, { active: number; xp: number }>;

/**
 * Until when the next step adds up, or null while there is nothing to add. It
 * stays behind the clock: an entry is stamped before its transaction commits,
 * so a newer moment could still get entries.
 */
export function nextStep(
	event: { endsAt: Date; foldedTo: Date },
	now: Date
): Date | null {
	const from = event.foldedTo.getTime();
	const to = Math.min(
		from + STEP_MS,
		now.getTime() - TUG_SETTLE_SECONDS * 1000,
		event.endsAt.getTime()
	);
	return to > from ? new Date(to) : null;
}

/** XP per player of these rows, from the moment the player picked a side. */
export function addUp(
	rows: Iterable<XpRow>,
	pickedAt: ReadonlyMap<string, Date>
): Map<string, number> {
	const sums = new Map<string, number>();
	for (const row of rows) {
		const id = String(row.userId);
		const from = pickedAt.get(id);
		if (from && row.delta > 0 && row.createdAt >= from) {
			sums.set(id, (sums.get(id) ?? 0) + row.delta);
		}
	}
	return sums;
}

export const scoresOf = (teams: Teams): Record<TugSide, number> => ({
	black: tugScore(teams.black.xp, teams.black.active),
	white: tugScore(teams.white.xp, teams.white.active),
});

/** The result when the event ends now; null when nobody played. */
export function resultOf(teams: Teams): "draw" | TugSide | null {
	if (teams.black.active + teams.white.active === 0) {
		return null;
	}
	return tugLeader(scoresOf(teams)) ?? "draw";
}

/** The sides that get the reward. */
export function rewardedSides(winner: string | null | undefined): TugSide[] {
	return TUG_SIDES.filter((side) => winner === "draw" || winner === side);
}

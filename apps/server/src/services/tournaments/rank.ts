// Who is ahead in a round (#108): the written tie rule
// (TOURNAMENT_TIE_RULES, @hype/contracts/tournaments) as one order. Pure, so
// a round that is counted twice gives the same result.

export interface RoundPlayer {
	/** When the task was finished. */
	completedAt: Date | null;
	enteredAt: Date;
	/** The place in the round before; null in the first round. */
	lastRank: number | null;
	progress: number;
	userId: string;
}

const NEVER = Number.POSITIVE_INFINITY;

/** Negative: `a` is ahead. Never 0 for two players. */
export function byRule(a: RoundPlayer, b: RoundPlayer): number {
	const doneA = a.completedAt?.getTime() ?? NEVER;
	const doneB = b.completedAt?.getTime() ?? NEVER;
	if (doneA !== doneB) {
		return doneA < doneB ? -1 : 1;
	}
	if (!a.completedAt && a.progress !== b.progress) {
		return b.progress - a.progress;
	}
	const rankA = a.lastRank ?? NEVER;
	const rankB = b.lastRank ?? NEVER;
	if (rankA !== rankB) {
		return rankA < rankB ? -1 : 1;
	}
	return (
		a.enteredAt.getTime() - b.enteredAt.getTime() ||
		// An id starts with the moment the account was made.
		(a.userId < b.userId ? -1 : 1)
	);
}

/** The players of a round, best first. */
export const inOrder = <T extends RoundPlayer>(players: readonly T[]): T[] =>
	[...players].sort(byRule);

/** Whether a player did anything in the round. */
export const scored = ({ completedAt, progress }: RoundPlayer): boolean =>
	completedAt !== null || progress > 0;

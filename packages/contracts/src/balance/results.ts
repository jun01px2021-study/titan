// How MvM runs went on each version of a weapon list (#1845), for staff.

/** The runs of one mission on one version. */
export interface BalanceVersionResult {
	/** Tries of a wave the teams lost, also of teams that never finished. */
	lostTries: number;
	/** Finished runs that count for the records. */
	runs: number;
	/** The middle time of those runs; null when nobody finished. */
	seconds: number | null;
	/** Tries of a wave, won and lost. */
	tries: number;
	version: number;
}

/** A mission with a run or a wave on a version of the list. */
export interface BalanceMissionResult {
	/** Played with the extended upgrades: an easier game, so apart. */
	extended: boolean;
	/** The mission's id on the records pages. */
	id: string;
	map: string;
	name: string;
	/** Newest first. */
	versions: BalanceVersionResult[];
}

export interface BalanceResults {
	/** The missions with the most runs first. */
	items: BalanceMissionResult[];
}

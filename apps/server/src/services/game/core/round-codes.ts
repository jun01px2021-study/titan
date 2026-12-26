// Which law codes depend on being in the round (titantf/titan#1747). The game
// servers decide it per event (include/titan/law/round.inc) and the API refuses
// by the same lists (../challenges-contracts/round-side.ts);
// scripts/game/law-round.test.ts compares the two. A trailing `*` is any ending.

/** No part of a round: these count wherever the player is. */
export const NO_ROUND_CODES = [
	"internal_*",
	"xp",
	"gem",
	"take_job",
	"finish_job*",
	"complete_quest",
	"claim_bounty",
	"place_bounty",
	"spend_credits",
	"supply_*",
	"newyear_show",
	"open_inventory",
	"contribute_teammision",
	"score_teammision",
	"win_teammission",
	"win_trivia",
	"tribute_rick",
] as const;

/** A round's end: also for a player who was in that round and is out now. */
export const ROUND_END_CODES = [
	"play_round",
	"play_wave",
	"top_damage*",
] as const;

/** What the boss, a robot or the activator has without a rule on their team. */
export const OTHER_SIDE_CODES = [
	"play_time",
	"play_active",
	"play_round",
	"play_wave",
	"ff2_*",
] as const;

const listed = (list: readonly string[], code: string): boolean =>
	list.some((known) =>
		known.endsWith("*") ? code.startsWith(known.slice(0, -1)) : code === known
	);

export interface RoundLaw {
	code: string;
	/** `self.teams` of its rule. */
	teams?: readonly string[];
}

/**
 * Can this progress come from a player who spent all of it on `other`, the team
 * that does not play the round? In Slender Fortress the API can't tell a proxy
 * from who waits there, so only a rule on that very team passes.
 */
export function countsOnOtherSide(
	{ code, teams }: RoundLaw,
	{ other, slender }: { other: "blue" | "red"; slender: boolean }
): boolean {
	return (
		listed(NO_ROUND_CODES, code) ||
		listed(ROUND_END_CODES, code) ||
		(!slender && listed(OTHER_SIDE_CODES, code)) ||
		(teams?.length === 1 && teams[0] === other)
	);
}

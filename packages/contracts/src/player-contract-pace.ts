// What the steps of a Workshop contract may ask (#1003): how many of an
// objective a player can really do in one life, in one round or within a time,
// and which bonus steps make sense. The server refuses with these rules and the
// designer shows them, so nothing published is impossible to finish.
// Zod free, like ./player-contract-rules.
import {
	PLAYER_CONTRACT_PACE_MIN,
	PLAYER_CONTRACT_PACES,
	type PlayerContractPace,
	type PlayerContractPaceDuring,
	type PlayerContractPaceId,
	playerContractPaceWords,
} from "./player-contract-rules";

interface PaceLimits {
	/** The most one life may ask. */
	life: number;
	/** The most one round may ask. */
	round: number;
	/** The fewest seconds a player needs for each. */
	seconds: number;
}

/**
 * Objectives that take a pace. Not here: amounts (damage, healing), and what a
 * player cannot repeat at will (tanks, objectives of one game mode).
 */
const PACE_LIMITS: Record<string, PaceLimits> = {
	assist: { life: 15, round: 30, seconds: 3 },
	capture_block: { life: 3, round: 5, seconds: 10 },
	capture_flag: { life: 2, round: 3, seconds: 60 },
	capture_point: { life: 3, round: 5, seconds: 20 },
	deflect: { life: 15, round: 40, seconds: 2 },
	deploy_ubercharge: { life: 5, round: 10, seconds: 40 },
	destroy_building: { life: 5, round: 15, seconds: 10 },
	direct_projectile: { life: 15, round: 40, seconds: 2 },
	dominate: { life: 3, round: 5, seconds: 30 },
	extinguish: { life: 5, round: 15, seconds: 5 },
	ignite: { life: 15, round: 40, seconds: 3 },
	kill: { life: 25, round: 50, seconds: 2 },
	kill_airborne: { life: 5, round: 10, seconds: 5 },
	kill_bomb_carrier: { life: 5, round: 10, seconds: 10 },
	kill_capper: { life: 5, round: 10, seconds: 5 },
	kill_crit: { life: 15, round: 30, seconds: 3 },
	kill_deliver_bomb: { life: 2, round: 3, seconds: 30 },
	kill_minicrit: { life: 15, round: 30, seconds: 3 },
	kill_rocketjump: { life: 5, round: 15, seconds: 10 },
	kill_sentry: { life: 15, round: 40, seconds: 3 },
	kill_skeleton: { life: 10, round: 25, seconds: 3 },
	reset_bomb: { life: 2, round: 3, seconds: 30 },
	revive_player: { life: 5, round: 15, seconds: 5 },
	rocket_jump: { life: 15, round: 50, seconds: 2 },
	sap_building: { life: 5, round: 15, seconds: 5 },
	sticky_jump: { life: 15, round: 50, seconds: 2 },
	stun: { life: 5, round: 15, seconds: 10 },
	teleport: { life: 5, round: 20, seconds: 10 },
};

/** A chosen kill type (headshots, backstabs) is much harder than any kill. */
const KILL_TYPE_LIMITS: PaceLimits = { life: 10, round: 20, seconds: 10 };

/** Can this objective be asked for in one life, one round or within a time? */
export const playerContractTakesPace = (code: string): boolean =>
	Object.hasOwn(PACE_LIMITS, code);

/** The most a player can do at this pace; 0 when that is not even two. */
export function playerContractPaceMax(
	code: string,
	pace: { during?: PlayerContractPaceDuring; within: PlayerContractPaceId },
	killTypes: readonly string[] = []
): number {
	const own = playerContractTakesPace(code) ? PACE_LIMITS[code] : undefined;
	if (!own) {
		return 0;
	}
	const hard = killTypes.length > 0 ? KILL_TYPE_LIMITS : own;
	const { max, seconds } = PLAYER_CONTRACT_PACES[pace.within];
	const caps: number[] = [max];
	if (seconds > 0) {
		caps.push(Math.floor(seconds / Math.max(own.seconds, hard.seconds)));
	}
	for (const span of [pace.within, pace.during]) {
		if (span === "life" || span === "round") {
			caps.push(own[span], hard[span]);
		}
	}
	const most = Math.min(...caps);
	return most >= PLAYER_CONTRACT_PACE_MIN ? most : 0;
}

/** Why a step cannot ask for this pace, in plain words (null: it can). */
export function playerContractPaceProblem({
	code,
	killTypes = [],
	pace,
}: {
	code: string;
	killTypes?: readonly string[];
	pace: PlayerContractPace;
}): string | null {
	if (!playerContractTakesPace(code)) {
		return "this objective can't be asked for in one life, in one round or within a time";
	}
	if (pace.during && PLAYER_CONTRACT_PACES[pace.within].seconds === 0) {
		return "one life or one round is already chosen, add a time or take one off";
	}
	const max = playerContractPaceMax(code, pace, killTypes);
	const words = playerContractPaceWords(pace);
	if (max === 0) {
		return `nobody can do this twice ${words}, choose more time`;
	}
	const fits =
		Number.isInteger(pace.count) &&
		pace.count >= PLAYER_CONTRACT_PACE_MIN &&
		pace.count <= max;
	return fits ? null : `${PLAYER_CONTRACT_PACE_MIN} to ${max} ${words}`;
}

/**
 * Why these steps do not work together (null: they do). A contract is done
 * when every task that is no bonus is done. Only a bonus with credits of its
 * own still counts then (#1795). A bonus that waits for the last needed task
 * is refused: the contract is done before it starts.
 */
export function playerContractStepsProblem(
	tasks: readonly { after?: boolean; bonus?: boolean }[]
): string | null {
	const needed = tasks.flatMap((t, i) => (t.bonus ? [] : [i]));
	if (needed.length === 0) {
		return "At least one task must not be a bonus.";
	}
	for (const [i, t] of tasks.entries()) {
		// The first task `i` waits for, straight or through the ones before it.
		let first = i;
		while (first > 0 && tasks[first]?.after) {
			first -= 1;
		}
		if (!t.bonus && first < i && tasks[i - 1]?.bonus) {
			return `Task ${i + 1} can't wait for task ${i}, which is a bonus.`;
		}
		if (t.bonus && needed.every((n) => n >= first && n < i)) {
			return `Task ${i + 1} can't be a bonus: the contract is done before it starts.`;
		}
	}
	return null;
}

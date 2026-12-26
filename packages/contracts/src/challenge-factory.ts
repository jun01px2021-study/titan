// A campaign contract as staff edit it in the admin (titantf/titan#2089): its
// text, its steps in order, their goals and what each pays.
import type { ChallengeCompletion } from "./challenges";

/** Steps one campaign contract can have in the editor. */
export const MAX_FACTORY_STEPS = 50;
/** Hours after which a step can open: 30 days. */
export const MAX_OPENS_AFTER_HOURS = 720;

export interface FactoryReward {
	image: string;
	itemId: string;
	name: string;
	quality: string;
	quantity: number;
	type: string;
}

/** One thing a step counts, as it is now. */
export interface FactoryGoal {
	/** Titan Law module, e.g. "kill". "" when the module is gone. */
	code: string;
	lawModuleId: string;
	map: string;
	/** Its own name; only the goals of a step with several have one. */
	name: string;
	parameters: string;
	points: number;
}

export interface FactoryStep {
	/** With several goals: do them all, or any one. null: one goal. */
	completion: ChallengeCompletion | null;
	description: string;
	/** Players who finished it. A finished step cannot be removed. */
	finished: number;
	goals: FactoryGoal[];
	id: string;
	name: string;
	/** Counts from this many hours after the player got the contract. */
	opensAfterHours: number | null;
	rewards: FactoryReward[];
}

export interface FactorySetDetail {
	description: string;
	id: string;
	isRoot: boolean;
	name: string;
	/** Starts by itself with a player's first join; nobody else gets it. */
	newPlayersOnly: boolean;
	/** 0 = all steps, -1 = no bonus, N = any N. */
	rewardRequirement: number;
	/** The bonus for the whole contract. */
	rewards: FactoryReward[];
	steps: FactoryStep[];
	/** Sent back with the changes, so nobody overwrites another edit. */
	version: string;
}

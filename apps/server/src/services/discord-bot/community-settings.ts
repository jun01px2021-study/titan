// The two settings of the bot's community parts, parsed. Both are off when
// unset, and off with a boot warning when any part of the value is wrong: a
// typo must never give out the wrong role or the wrong amount.
//
//   DISCORD_ROLE_RULES        "level:10=<role id>,level:50=<role id>,
//                              plus=<role id>,donor=<role id>,season:10=<role id>,
//                              maniac:orange=<role id>,maniac:scout=<role id>"
//   DISCORD_ACTIVITY_CREDITS  "<cents per five minutes>,<cents a day>"
import { maniacTitle } from "@hype/contracts/maniac-titles";

import { SEASON_TOP } from "../progression/seasons/leaderboard";

interface Tier {
	/** The level to reach, or the season rank to be within. */
	at: number;
	role: string;
}

/** From the setting, or a role the bot made itself (./maniac-roles.ts). */
interface ManiacRule {
	role: string;
	/** Id of a Maniac title (#779): "orange", "scout", "titan". */
	title: string;
}

export interface RoleRules {
	donor: string[];
	level: Tier[];
	maniac: ManiacRule[];
	plus: string[];
	season: Tier[];
}

/** What the rules look at. */
export interface RoleFacts {
	donor: boolean;
	level: number;
	/** Ids of the Maniac titles held now. */
	maniac: readonly string[];
	plus: boolean;
	seasonRank: number | null;
}

export interface ActivityRates {
	perDay: number;
	perSlot: number;
}

export type Setting<T> = { problem: string } | { value: T | null };

const TIER_RULE = /^(level|season):([1-9]\d{0,3})=(\d{15,22})$/;
const MANIAC_RULE = /^maniac:([a-z0-9-]{1,32})=(\d{15,22})$/;
const PLAIN_RULE = /^(plus|donor)=(\d{15,22})$/;
const RATES = /^([1-9]\d{0,4}),([1-9]\d{0,4})$/;

/** A refusal never repeats the value: it goes to the log. */
export function parseRoleRules(raw: string | undefined): Setting<RoleRules> {
	const text = raw?.trim();
	if (!text) {
		return { value: null };
	}
	const rules: RoleRules = {
		donor: [],
		level: [],
		maniac: [],
		plus: [],
		season: [],
	};
	for (const [i, entry] of text.split(",").entries()) {
		const tier = TIER_RULE.exec(entry.trim());
		const maniac = MANIAC_RULE.exec(entry.trim());
		const plain = PLAIN_RULE.exec(entry.trim());
		if (tier?.[3]) {
			const at = Number(tier[2]);
			if (tier[1] === "season" && at > SEASON_TOP) {
				return {
					problem: `rule ${i + 1}: season ranks go up to ${SEASON_TOP}`,
				};
			}
			rules[tier[1] as "level" | "season"].push({ at, role: tier[3] });
		} else if (maniac?.[1] && maniac[2]) {
			if (!maniacTitle(maniac[1])) {
				return { problem: `rule ${i + 1}: there is no such Maniac title` };
			}
			rules.maniac.push({ role: maniac[2], title: maniac[1] });
		} else if (plain?.[2]) {
			rules[plain[1] as "donor" | "plus"].push(plain[2]);
		} else {
			return { problem: `rule ${i + 1} is not a role rule` };
		}
	}
	return { value: rules };
}

export function parseActivityRates(
	raw: string | undefined
): Setting<ActivityRates> {
	const text = raw?.trim();
	if (!text) {
		return { value: null };
	}
	const match = RATES.exec(text);
	const perSlot = Number(match?.[1]);
	const perDay = Number(match?.[2]);
	return match && perSlot <= perDay
		? { value: { perDay, perSlot } }
		: { problem: "expected two whole numbers, per five minutes and per day" };
}

/** Every role the rules speak about. The bot touches no other role. */
export const managedRoles = (rules: RoleRules): string[] => [
	...new Set([
		...rules.donor,
		...rules.plus,
		...[...rules.level, ...rules.season, ...rules.maniac].map((t) => t.role),
	]),
];

/**
 * The roles a player should have: the highest level tier reached, the best
 * season tier reached, a role for each Maniac title held, and the plain ones.
 */
export function wantedRoles(rules: RoleRules, facts: RoleFacts): string[] {
	const [level] = rules.level
		.filter((t) => facts.level >= t.at)
		.sort((a, b) => b.at - a.at);
	const { seasonRank } = facts;
	const season =
		seasonRank === null
			? undefined
			: rules.season
					.filter((t) => seasonRank <= t.at)
					.sort((a, b) => a.at - b.at)[0];
	return [
		...new Set([
			...(facts.donor ? rules.donor : []),
			...(facts.plus ? rules.plus : []),
			...(level ? [level.role] : []),
			...(season ? [season.role] : []),
			...rules.maniac
				.filter((rule) => facts.maniac.includes(rule.title))
				.map((rule) => rule.role),
		]),
	];
}

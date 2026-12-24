/** Withdrawal rules without zod, for client bundles (`./withdrawal-requirements` has the schemas). */

/** Defaults until staff save the settings (admin, Economy > Withdrawals). */
export const WITHDRAWAL_DEFAULTS = {
	/** Most refined one player may withdraw in 24 hours, at any level. */
	dailyMax: 50,
	/** More refined per 24 hours for each level above the minimum. */
	dailyPerLevel: 1,
	/** More refined per 24 hours for each point of trade reputation above 0. */
	dailyPerReputation: 1,
	/** Refined per 24 hours at the minimum level. */
	dailyRefined: 10,
	minAccountDays: 14,
	minLevel: 25,
	minPlayHours: 10,
	/** Lowest trade reputation; 0 = not below zero. */
	minReputation: 0,
} as const;

/** Most refined that trade reputation adds to a daily limit, at any setting. */
export const DAILY_REPUTATION_MAX = 10;

/**
 * No withdrawal for this many days after gems were bought with TF2 items, from
 * the trade bot or from staff: Steam can still take a trade back in that time
 * (#524).
 */
export const BOT_GEMS_HOLD_DAYS = 7;

export const WITHDRAWAL_REQUIREMENT_KEYS = [
	"steam",
	"level",
	"playtime",
	"accountAge",
	"titanBan",
	"tradeBan",
	"steamBan",
	"reputation",
	"gems",
	"newGems",
	"dailyLimit",
] as const;
export type WithdrawalRequirementKey =
	(typeof WITHDRAWAL_REQUIREMENT_KEYS)[number];

/** `unknown`: it could not be checked just now, which counts as not met. */
export const WITHDRAWAL_REQUIREMENT_STATES = [
	"met",
	"missing",
	"unknown",
] as const;
export type WithdrawalRequirementState =
	(typeof WITHDRAWAL_REQUIREMENT_STATES)[number];

export interface WithdrawalRequirementFacts {
	/**
	 * What the player has: a level, hours, days, gems or refined. For `newGems`
	 * the hours until they can withdraw again.
	 */
	have: number | null;
	key: WithdrawalRequirementKey;
	/** What it takes, in the same unit. */
	need: number | null;
	state: WithdrawalRequirementState;
}

const count = (n: number, one: string) =>
	`${n.toLocaleString("en-US")} ${one}${n === 1 ? "" : "s"}`;

/** The titles of requirements that are not met, for staff, as one line. */
export const unmetRequirementsText = (
	unmet: WithdrawalRequirementFacts[]
): string =>
	unmet
		.map(
			(r) =>
				`${withdrawalRequirementText(r).title}${r.state === "unknown" ? " (not checked)" : ""}`
		)
		.join("; ");

/** 123 → "5 days and 3 hours". */
function waitText(hours: number): string {
	const days = Math.floor(hours / 24);
	const rest = hours % 24;
	return [
		...(days > 0 ? [count(days, "day")] : []),
		...(rest > 0 || days === 0 ? [count(rest, "hour")] : []),
	].join(" and ");
}

/** From the trade bot or earned by playing: the only gems that leave (#524). */
function gemsText(
	{ state }: WithdrawalRequirementFacts,
	have: number,
	need: number
): string {
	if (state === "unknown") {
		return "It is not known where the gems of this order came from.";
	}
	if (have === 0) {
		return "You have none. Gems from the trade bot and gems you earn by playing count.";
	}
	const some = `You have ${have.toLocaleString("en-US")}`;
	return state === "met"
		? `${some}.`
		: `${some} and need ${need.toLocaleString("en-US")}.`;
}

/** One requirement in words, shared by the Bank page and the API's refusal. */
export function withdrawalRequirementText(r: WithdrawalRequirementFacts): {
	detail: string;
	title: string;
} {
	const have = r.have ?? 0;
	const need = r.need ?? 0;
	const met = r.state === "met";
	switch (r.key) {
		case "steam":
			return {
				detail: met
					? "Your account is linked to Steam."
					: "Sign in with Steam to link your account.",
				title: "Steam account linked",
			};
		case "level":
			return {
				detail: met
					? `You are level ${have}.`
					: `You are level ${have}. ${count(need - have, "level")} to go.`,
				title: `Level ${need}`,
			};
		case "playtime":
			return {
				detail: `You have played ${count(have, "hour")}.`,
				title: `${count(need, "hour")} played on Titan servers`,
			};
		case "accountAge":
			return {
				detail:
					r.have === null
						? "Your account is old enough."
						: `Your account is ${count(have, "day")} old.`,
				title: `Account at least ${count(need, "day")} old`,
			};
		case "titanBan":
			return {
				detail: met
					? "You have no active ban."
					: "You have an active ban on Titan.",
				title: "No active ban on Titan",
			};
		case "tradeBan":
			return {
				detail: met
					? "You have no trade ban."
					: "You have a trade ban. See why and until when on titan.tf/trade-ban.",
				title: "No trade ban on Titan",
			};
		case "reputation":
			return {
				detail: `Your trade reputation is ${have}.`,
				title:
					need === 0
						? "Trade reputation not below zero"
						: `Trade reputation of at least ${need}`,
			};
		case "gems":
			return {
				detail: gemsText(r, have, need),
				title: "Gems that can be withdrawn",
			};
		case "newGems":
			return {
				detail: `You bought gems with TF2 items. You can withdraw in ${waitText(have)}.`,
				title: `No gems bought with TF2 items in the last ${count(need, "day")}`,
			};
		case "steamBan":
			if (r.state === "unknown") {
				return {
					detail: "Steam did not answer. Try again in a few minutes.",
					title: "No Steam trade ban",
				};
			}
			return {
				detail: met
					? "Your Steam account can trade."
					: "Steam has banned your account from trading or from its community.",
				title: "No Steam trade ban",
			};
		default:
			return {
				detail: `You have withdrawn ${have.toLocaleString("en-US")} in the last 24 hours.`,
				title: `Up to ${need.toLocaleString("en-US")} refined in 24 hours`,
			};
	}
}

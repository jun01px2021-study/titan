// What each Edit players form sends and how the confirm step words it
// (pure; unit-tested in grant-rules.test.ts). Amounts are picked from
// presets or typed; money travels as integer cents.
import {
	COMEBACK_MAX_DAYS,
	COMEBACK_MIN_DAYS,
} from "@hype/contracts/comeback-codes";
import {
	type DurationChoice,
	durationSeconds,
} from "@/components/admin/pickers/duration";
import type { BalanceChange } from "@/components/admin/pickers/player-field";

import { parseCents, parseWhole } from "./staff-fields";

export interface Preset {
	label: string;
	value: string;
}

export const GRANT_KINDS = ["plus", "gems", "credits", "giveaway"] as const;
export type GrantKind = (typeof GRANT_KINDS)[number];

export interface GrantSpec {
	/** What the amount box holds. */
	amountLabel: string;
	amountPresets: readonly Preset[];
	/** Typed as dollars (credits) rather than a whole number. */
	dollars: boolean;
	endpoint: string;
	/** The note under the form. */
	note: string;
	submit: string;
	tab: string;
	title: string;
}

const GEM_PRESETS: Preset[] = ["100", "400", "1000", "2500", "5000"].map(
	(value) => ({ label: Number(value).toLocaleString("en-US"), value })
);

export const GRANTS: Record<GrantKind, GrantSpec> = {
	credits: {
		amountLabel: "Credits",
		amountPresets: ["1", "5", "10", "25", "50"].map((value) => ({
			label: `$${value}`,
			value,
		})),
		dollars: true,
		endpoint: "/api/commerce/admin/credits",
		note: "Creates a delivered 'Buy Credits' order and adds the credits to their wallet.",
		submit: "Add credits",
		tab: "Credits",
		title: "Add credits",
	},
	gems: {
		amountLabel: "Gems",
		amountPresets: GEM_PRESETS,
		dollars: false,
		endpoint: "/api/commerce/admin/gems",
		note: "Creates a delivered 'Buy Gems' order and adds the gems.",
		submit: "Add gems",
		tab: "Gems",
		title: "Add gems",
	},
	giveaway: {
		amountLabel: "Gems",
		amountPresets: GEM_PRESETS,
		dollars: false,
		endpoint: "/api/commerce/admin/gems",
		note: "Gems from a promotion. The player gets a 'Promotion Reward' notification.",
		submit: "Give gems",
		tab: "Giveaway gems",
		title: "Giveaway gems",
	},
	plus: {
		amountLabel: "Months",
		amountPresets: ["1", "3", "6", "12"].map((value) => ({
			label: value === "1" ? "1 month" : `${value} months`,
			value,
		})),
		dollars: false,
		endpoint: "/api/commerce/admin/plus",
		note: "Records the payment and extends Titan+. First-time subscribers get 1 month extra. The player is notified.",
		submit: "Grant Titan+",
		tab: "Titan+",
		title: "New Titan+ subscriber",
	},
};

export interface GrantInput {
	/** Months, gems, or credits in dollars, as typed or picked. */
	amount: string;
	/** Titan+ only: what they paid in SG$ ("0" for a free grant). */
	paid: string;
}

export type Built =
	| {
			body: Record<string, unknown>;
			change: BalanceChange;
			/** One line for the confirm step and the toast: "400 gems". */
			what: string;
	  }
	| { invalid: string };

const plural = (n: number, one: string, many = `${one}s`) =>
	`${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

const dollars = (cents: number) =>
	`$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;

/** The body of a grant for one player, or the first field that is wrong. */
export function buildGrant(
	kind: GrantKind,
	input: GrantInput,
	steamId: string | null
): Built {
	if (!steamId) {
		return { invalid: "Choose a player first" };
	}
	if (kind === "credits") {
		const cents = parseCents(input.amount);
		if (!cents) {
			return { invalid: "Enter the credits in dollars, like 10 or 2.50" };
		}
		return {
			body: { amountCents: cents, steamId },
			change: { credits: cents },
			what: `${dollars(cents)} credits`,
		};
	}
	const amount = parseWhole(input.amount);
	if (!amount) {
		return {
			invalid: `Pick or type the ${GRANTS[kind].amountLabel.toLowerCase()}`,
		};
	}
	if (kind === "plus") {
		const paid = parseCents(input.paid);
		if (paid === undefined) {
			return { invalid: "Enter what they paid in SG$, or pick Free" };
		}
		return {
			body: { amountCents: paid, currency: "SGD", months: amount, steamId },
			change: { plusMonths: amount },
			what: `${plural(amount, "month")} of Titan+ (${paid === 0 ? "free" : `paid SG${dollars(paid)}`})`,
		};
	}
	return {
		body: { amount, giveaway: kind === "giveaway", steamId },
		change: { gems: amount },
		what: `${plural(amount, "gem")}${kind === "giveaway" ? " (giveaway)" : ""}`,
	};
}

/* -------------------------------- promo codes ------------------------------- */

export const REWARD_TYPES = ["gems", "credits", "plus"] as const;
export type RewardType = (typeof REWARD_TYPES)[number];

export const REWARD_LABEL: Record<RewardType, string> = {
	credits: "Credits",
	gems: "Gems",
	plus: "Titan+",
};

export const REWARD_PRESETS: Record<RewardType, readonly Preset[]> = {
	credits: GRANTS.credits.amountPresets,
	gems: GEM_PRESETS,
	plus: GRANTS.plus.amountPresets,
};

export const USES_PRESETS: readonly Preset[] = [
	{ label: "1 use", value: "1" },
	{ label: "10", value: "10" },
	{ label: "100", value: "100" },
	{ label: "Unlimited", value: "0" },
];

export const CODE_PATTERN = /^[\w-]{3,64}$/;

/** Who can redeem a new code. */
export const PROMO_AUDIENCES = ["everyone", "returning"] as const;
export type PromoAudience = (typeof PROMO_AUDIENCES)[number];

export const AUDIENCE_LABEL: Record<PromoAudience, string> = {
	everyone: "Everyone",
	returning: "Returning players",
};

export interface PromoInput {
	audience: PromoAudience;
	/** Returning players only: how many days they were away, as typed. */
	awayDays: string;
	code: string;
	comments: string;
	rewardAmount: string;
	rewardType: RewardType;
	uses: string;
	validity: DurationChoice;
}

/** Reward words for the confirm step: "400 gems", "$10.00 credits", "3 months of Titan+". */
export function rewardWords(type: RewardType, amount: number): string {
	if (type === "credits") {
		return `${dollars(amount)} credits`;
	}
	return type === "gems"
		? plural(amount, "gem")
		: `${plural(amount, "month")} of Titan+`;
}

/** The body of a new promo code, or the first field that is wrong. */
export function buildPromo(input: PromoInput, now: Date): Built {
	const code = input.code.trim();
	if (!CODE_PATTERN.test(code)) {
		return { invalid: "Code: 3 to 64 letters, digits, - or _" };
	}
	const amount =
		input.rewardType === "credits"
			? parseCents(input.rewardAmount)
			: parseWhole(input.rewardAmount);
	if (!amount) {
		return { invalid: "Pick or type the reward amount" };
	}
	const validSeconds = durationSeconds(input.validity, now);
	if (validSeconds === undefined) {
		return { invalid: "Pick an end date in the future (at most 10 years)" };
	}
	const uses = parseWhole(input.uses);
	if (uses === undefined) {
		return { invalid: "Pick how many times it can be used" };
	}
	const awayDays =
		input.audience === "returning" ? parseWhole(input.awayDays) : 0;
	if (
		awayDays === undefined ||
		(input.audience === "returning" &&
			(awayDays < COMEBACK_MIN_DAYS || awayDays > COMEBACK_MAX_DAYS))
	) {
		return {
			invalid: `Type how many days they must have been away, ${COMEBACK_MIN_DAYS} to ${COMEBACK_MAX_DAYS}`,
		};
	}
	return {
		body: {
			awayDays,
			code,
			comments: input.comments.trim(),
			reward: { amount, type: input.rewardType },
			uses,
			validSeconds,
		},
		change: {},
		what: `${code}: ${rewardWords(input.rewardType, amount)}, ${uses === 0 ? "unlimited uses" : plural(uses, "use")}${awayDays > 0 ? `, for players away ${awayDays} days or more` : ""}`,
	};
}

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A fresh code like TITAN-7KQ2MX (no 0/O or 1/I to misread). */
export function randomCode(random: () => number = Math.random): string {
	let tail = "";
	for (let i = 0; i < 6; i += 1) {
		tail += CODE_CHARS[Math.floor(random() * CODE_CHARS.length)] ?? "X";
	}
	return `TITAN-${tail}`;
}

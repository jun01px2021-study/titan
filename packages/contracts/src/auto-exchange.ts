// Automatic exchange of gems for credits (titantf/titan#243): the player's
// rule, when it runs next and how it reads. Shared by the API server and the
// web app; no zod here (./auto-exchange-schemas has the wire schemas), so
// none of it reaches the client bundle. Schedules run on Titan's clock (UTC).

/** Fewest gems a "when I have" rule may wait for. */
export const AUTO_EXCHANGE_MIN_THRESHOLD = 10;
/** Most gems one conversion takes, and the highest threshold or keep. */
export const AUTO_EXCHANGE_MAX_GEMS = 1_000_000;
/** A "when I have" rule converts at most once in this time. */
export const AUTO_EXCHANGE_GAP_MS = 60 * 60_000;
/** Refusals in a row after which it pauses itself. */
export const AUTO_EXCHANGE_MAX_REFUSALS = 3;
/** Automatic exchanges the page lists. */
export const AUTO_EXCHANGE_HISTORY = 10;

export const AUTO_EXCHANGE_KINDS = ["daily", "weekly", "threshold"] as const;
export type AutoExchangeKind = (typeof AUTO_EXCHANGE_KINDS)[number];

/** `weekday`: 0 is Sunday. `hour`: 0 to 23. Both UTC. */
export type AutoExchangeRule =
	| { hour: number; kind: "daily" }
	| { hour: number; kind: "weekly"; weekday: number }
	| { kind: "threshold"; threshold: number };

export const AUTO_EXCHANGE_STATUSES = ["on", "off", "paused"] as const;
export type AutoExchangeStatus = (typeof AUTO_EXCHANGE_STATUSES)[number];

/** `skipped`: nothing to convert. `refused`: a rule of the exchange said no. */
export const AUTO_EXCHANGE_RUN_STATES = ["done", "skipped", "refused"] as const;
export type AutoExchangeRunState = (typeof AUTO_EXCHANGE_RUN_STATES)[number];

export interface AutoExchangeSetting {
	/** Gems that always stay in the account. */
	keep: number;
	/** The next scheduled time; null when off, paused or waiting for gems. */
	nextRunAt: string | null;
	/** Why it paused itself; null otherwise. */
	pausedReason: string | null;
	rule: AutoExchangeRule;
	status: AutoExchangeStatus;
}

export interface AutoExchangeRun {
	at: string;
	creditsCents: number;
	gems: number;
	id: string;
	/** Why nothing was converted; null when it was. */
	message: string | null;
	state: AutoExchangeRunState;
}

export interface AutoExchangeView {
	/** Newest first. */
	history: AutoExchangeRun[];
	/** Credits (cents) for one gem now. */
	rateCents: number;
	/** null: never turned on. */
	setting: AutoExchangeSetting | null;
}

/** Turning on names the rate the player agreed to. */
export type AutoExchangeRequest =
	| { keep: number; on: true; rateCents: number; rule: AutoExchangeRule }
	| { on: false };

export const WEEKDAY_NAMES = [
	"Sunday",
	"Monday",
	"Tuesday",
	"Wednesday",
	"Thursday",
	"Friday",
	"Saturday",
] as const;

const DAY_MS = 86_400_000;

/** The first time of a daily or weekly rule strictly after `after`. */
export function nextScheduledExchange(
	rule: Exclude<AutoExchangeRule, { kind: "threshold" }>,
	after: Date
): Date {
	const today = Date.UTC(
		after.getUTCFullYear(),
		after.getUTCMonth(),
		after.getUTCDate(),
		rule.hour
	);
	const days =
		rule.kind === "weekly" ? (rule.weekday - after.getUTCDay() + 7) % 7 : 0;
	const at = today + days * DAY_MS;
	const step = rule.kind === "weekly" ? 7 * DAY_MS : DAY_MS;
	return new Date(at > after.getTime() ? at : at + step);
}

/** Gems a conversion takes from a balance: all above `keep`, up to the most. */
export const gemsAboveKeep = (gems: number, keep: number): number =>
	Math.min(Math.max(0, gems - keep), AUTO_EXCHANGE_MAX_GEMS);

export const hourLabel = (hour: number): string =>
	`${String(hour).padStart(2, "0")}:00 UTC`;

/** "Every Sunday at 15:00 UTC", "When you have 500 gems or more". */
export function ruleWords(rule: AutoExchangeRule): string {
	switch (rule.kind) {
		case "daily":
			return `Every day at ${hourLabel(rule.hour)}`;
		case "weekly":
			return `Every ${WEEKDAY_NAMES[rule.weekday] ?? "week"} at ${hourLabel(rule.hour)}`;
		default:
			return `When you have ${rule.threshold.toLocaleString("en-US")} gems or more`;
	}
}

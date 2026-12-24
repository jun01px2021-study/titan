// The automatic exchange form (#243): what the player typed, what is wrong
// with it and the rule it makes. Pure, tested in form.test.ts.
import {
	AUTO_EXCHANGE_MAX_GEMS,
	AUTO_EXCHANGE_MIN_THRESHOLD,
	type AutoExchangeKind,
	type AutoExchangeRule,
	type AutoExchangeSetting,
} from "@hype/contracts/auto-exchange";

import { formatNumberFull } from "@/lib/format";

export interface AutoForm {
	hour: string;
	keep: string;
	kind: AutoExchangeKind;
	threshold: string;
	weekday: string;
}

export const AUTO_IDS = {
	hour: "auto-exchange-hour",
	keep: "auto-exchange-keep",
	kind: "auto-exchange-kind",
	threshold: "auto-exchange-threshold",
	weekday: "auto-exchange-weekday",
} as const;

const SEPARATORS = /[\s,]/g;
const DIGITS = /^\d{1,9}$/;

/** "1,500" is 1500; empty, a fraction or a word is null. */
export function wholeGems(text: string): number | null {
	const digits = text.replace(SEPARATORS, "");
	return DIGITS.test(digits) ? Number(digits) : null;
}

/** The saved rule, or a weekly one that keeps nothing. */
export function formOf(setting: AutoExchangeSetting | null): AutoForm {
	const rule = setting?.rule;
	return {
		hour: String(rule && rule.kind !== "threshold" ? rule.hour : 12),
		keep: String(setting?.keep ?? 0),
		kind: rule?.kind ?? "weekly",
		threshold: String(rule?.kind === "threshold" ? rule.threshold : 100),
		weekday: String(rule?.kind === "weekly" ? rule.weekday : 0),
	};
}

export function ruleOfForm(form: AutoForm): AutoExchangeRule {
	const hour = Number(form.hour);
	switch (form.kind) {
		case "daily":
			return { hour, kind: "daily" };
		case "weekly":
			return { hour, kind: "weekly", weekday: Number(form.weekday) };
		default:
			return { kind: "threshold", threshold: wholeGems(form.threshold) ?? 0 };
	}
}

/** What is wrong, by the id of the field. */
export function errorsOf(form: AutoForm): Record<string, string | null> {
	const keep = wholeGems(form.keep);
	const most = `Enter at most ${formatNumberFull(AUTO_EXCHANGE_MAX_GEMS)}.`;
	const errors: Record<string, string | null> = {
		[AUTO_IDS.keep]: null,
		[AUTO_IDS.threshold]: null,
	};
	if (keep === null) {
		errors[AUTO_IDS.keep] = "Enter a whole number of gems, or 0.";
	} else if (keep > AUTO_EXCHANGE_MAX_GEMS) {
		errors[AUTO_IDS.keep] = most;
	}
	if (form.kind === "threshold") {
		const threshold = wholeGems(form.threshold);
		if (threshold === null || threshold < AUTO_EXCHANGE_MIN_THRESHOLD) {
			errors[AUTO_IDS.threshold] =
				`Enter a whole number of gems, ${AUTO_EXCHANGE_MIN_THRESHOLD} or more.`;
		} else if (threshold > AUTO_EXCHANGE_MAX_GEMS) {
			errors[AUTO_IDS.threshold] = most;
		} else if (keep !== null && threshold <= keep) {
			errors[AUTO_IDS.threshold] = "This must be more than the gems you keep.";
		}
	}
	return errors;
}

// Which optional mail a player gets, from their `email_addresses` row:
// `optOut` lists the switches they turned off (mail groups that start on and
// notification categories), `optIn` the groups that start off (the daily
// digest) and that they turned on.
import { EmailAddressModel } from "@hype/db";

import {
	EMAIL_CATEGORIES,
	EMAIL_TOPICS,
	type EmailCategory,
	type EmailKind,
	type EmailTopic,
	type EmailUnsubscribeTarget,
	KIND_CATEGORY,
	KIND_TOPIC,
	OPT_IN_EMAIL_CATEGORIES,
} from "./types";

export interface EmailPrefsState {
	readonly optIn?: readonly string[] | null;
	readonly optOut?: readonly string[] | null;
}

const optInOnly = (target: EmailUnsubscribeTarget): boolean =>
	(OPT_IN_EMAIL_CATEGORIES as readonly string[]).includes(target);

/** Whether one switch is on. */
export function emailTargetOn(
	state: EmailPrefsState | null | undefined,
	target: EmailUnsubscribeTarget
): boolean {
	return optInOnly(target)
		? (state?.optIn ?? []).includes(target)
		: !(state?.optOut ?? []).includes(target);
}

/** Whether a kind of mail may go out: required mail always may. */
export function emailKindAllowed(
	state: EmailPrefsState | null | undefined,
	kind: EmailKind
): boolean {
	const category = KIND_CATEGORY[kind];
	if (category === "required") {
		return true;
	}
	const topic = KIND_TOPIC[kind];
	return (
		emailTargetOn(state, category) && !(topic && !emailTargetOn(state, topic))
	);
}

/** The switch a mail's unsubscribe link turns off (null: required mail). */
export function unsubscribeTargetFor(
	kind: EmailKind
): EmailUnsubscribeTarget | null {
	const category = KIND_CATEGORY[kind];
	if (category === "required") {
		return null;
	}
	return KIND_TOPIC[kind] ?? category;
}

export function emailSwitches(state: EmailPrefsState | null | undefined): {
	categories: Record<EmailCategory, boolean>;
	topics: Record<EmailTopic, boolean>;
} {
	return {
		categories: Object.fromEntries(
			EMAIL_CATEGORIES.map((c) => [c, emailTargetOn(state, c)])
		) as Record<EmailCategory, boolean>,
		topics: Object.fromEntries(
			EMAIL_TOPICS.map((t) => [t, emailTargetOn(state, t)])
		) as Record<EmailTopic, boolean>,
	};
}

/** Turn switches on or off (required mail is always sent). */
export async function setEmailSwitches(
	userId: string,
	changes: Partial<Record<EmailUnsubscribeTarget, boolean>>
): Promise<void> {
	const entries = Object.entries(changes).filter(
		(e): e is [EmailUnsubscribeTarget, boolean] => typeof e[1] === "boolean"
	);
	const pick = (optIn: boolean, value: boolean) =>
		entries
			.filter(([t, v]) => optInOnly(t) === optIn && v === value)
			.map(([t]) => t);
	const addOut = pick(false, false);
	const pullOut = pick(false, true);
	const addIn = pick(true, true);
	const pullIn = pick(true, false);
	// Adds and pulls are two writes: one update may not $addToSet and $pull
	// the same array.
	if (addOut.length > 0 || addIn.length > 0) {
		await EmailAddressModel.updateOne(
			{ userId },
			{
				$addToSet: {
					...(addOut.length > 0 ? { optOut: { $each: addOut } } : {}),
					...(addIn.length > 0 ? { optIn: { $each: addIn } } : {}),
				},
			},
			{ upsert: true }
		);
	}
	if (pullOut.length > 0 || pullIn.length > 0) {
		await EmailAddressModel.updateOne(
			{ userId },
			{
				$pull: {
					...(pullOut.length > 0 ? { optOut: { $in: pullOut } } : {}),
					...(pullIn.length > 0 ? { optIn: { $in: pullIn } } : {}),
				},
			}
		);
	}
}

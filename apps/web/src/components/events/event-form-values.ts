// Rules and wire conversion of the event form (pure, no React).
import type { DiscordEventValues } from "@hype/contracts/events";

import { ApiError } from "@/lib/api-client";

import type { EventFormValues, RepeatInterval } from "./types";
import { toDateInput, toLocalInput } from "./utils";

export const MAX_EVENT_TAGS = 10;
export const MAX_EVENT_BOOSTS = 8;

export const REPEAT_OPTIONS: { label: string; value: RepeatInterval }[] = [
	{ label: "No repeat", value: "none" },
	{ label: "Every day", value: "day" },
	{ label: "Every week", value: "week" },
	{ label: "Every month", value: "month" },
	{ label: "Every year", value: "year" },
];

const HOUR_MS = 3_600_000;
/** How long an event lasts when nobody says. */
const DEFAULT_LENGTH_MS = 2 * HOUR_MS;
const TRAILING_COMMA_RE = /,$/;

/**
 * A new event: starts at a full hour, one to two hours from now (time to have
 * it approved and to tell people), lasts two hours, nothing else set.
 */
export function newEventValues(now = new Date()): EventFormValues {
	const start = new Date(now.getTime() + 2 * HOUR_MS);
	start.setMinutes(0, 0, 0);
	return {
		banner: "",
		boosts: [],
		canRegister: false,
		challengeSetId: null,
		coHostIds: [],
		contractIds: [],
		description: "",
		endAt: toLocalInput(new Date(start.getTime() + DEFAULT_LENGTH_MS)),
		hostId: null,
		link: "",
		repeatEnd: null,
		repeatInterval: "none",
		serverIp: "",
		startAt: toLocalInput(start),
		system: false,
		tags: [],
		title: "",
	};
}

/**
 * The saved event as input values (`datetime-local` and `date` on this
 * device's clock). Run it in the browser: on the server it would read the
 * server's time zone.
 */
export function editEventValues(initial: EventFormValues): EventFormValues {
	return {
		...initial,
		hostId: initial.hostId ?? null,
		endAt: toLocalInput(initial.endAt),
		repeatEnd: initial.repeatEnd ? toDateInput(initial.repeatEnd) : null,
		startAt: toLocalInput(initial.startAt),
	};
}

/**
 * The request body: times as ISO strings, the repeat end as the last second
 * of its day, and no repeat end when the event does not repeat.
 */
export function eventRequestBody(values: EventFormValues): EventFormValues {
	return {
		...values,
		endAt: new Date(values.endAt).toISOString(),
		repeatEnd:
			values.repeatInterval !== "none" && values.repeatEnd
				? new Date(`${values.repeatEnd}T23:59:59`).toISOString()
				: null,
		startAt: new Date(values.startAt).toISOString(),
	};
}

/** An all-day event is stored with the same start and end. */
export const isAllDay = (values: Pick<EventFormValues, "endAt" | "startAt">) =>
	values.startAt === values.endAt;

/**
 * Turning all-day on pins start and end to midnight of the start day;
 * turning it off ends the event at 23:59 of that day.
 */
export function withAllDay(
	values: EventFormValues,
	allDay: boolean
): EventFormValues {
	const day = values.startAt.slice(0, 10);
	return allDay
		? { ...values, endAt: `${day}T00:00`, startAt: `${day}T00:00` }
		: { ...values, endAt: `${day}T23:59` };
}

/**
 * How long the event lasts in ms (0: all-day), or null while a time is missing
 * or the end is before the start.
 */
export function eventLength(
	values: Pick<EventFormValues, "endAt" | "startAt">
): number | null {
	const ms =
		new Date(values.endAt).getTime() - new Date(values.startAt).getTime();
	return ms >= 0 ? ms : null;
}

/**
 * The event moved to a new start, still `length` ms long; an all-day event
 * stays all-day. The end stays where it is without a length, or while the start
 * is empty or its year is half-typed ("0002").
 */
export function withStart(
	values: EventFormValues,
	startAt: string,
	length: number | null
): EventFormValues {
	const moved = { ...values, startAt };
	const start = new Date(startAt);
	if (length === null || !(start.getFullYear() >= 1000)) {
		return moved;
	}
	return length === 0
		? withAllDay(moved, true)
		: { ...moved, endAt: toLocalInput(new Date(start.getTime() + length)) };
}

/**
 * The form filled in from a Discord event. What Discord does not have (a
 * banner, details, a server) stays as it is; without an end time the event
 * keeps its length, and an all-day one gets the default length.
 */
export function withDiscordEvent(
	values: EventFormValues,
	event: DiscordEventValues
): EventFormValues {
	const moved = withStart(
		values,
		toLocalInput(event.startAt),
		eventLength(values) || DEFAULT_LENGTH_MS
	);
	return {
		...moved,
		banner: event.banner || values.banner,
		description: event.description || values.description,
		endAt: event.endAt ? toLocalInput(event.endAt) : moved.endAt,
		link: event.link || values.link,
		serverIp: event.serverIp || values.serverIp,
		title: event.title,
	};
}

/**
 * The co-hosts to send: undefined when they are as saved, so the server keeps
 * its list (another host may have changed it since the form opened).
 */
export function changedCoHosts(
	ids: string[],
	saved: string[] = []
): string[] | undefined {
	const same =
		ids.length === saved.length && ids.every((id) => saved.includes(id));
	return same ? undefined : ids;
}

/**
 * The toast for a failed save: the first form error, else the first field
 * error as "field: message", else the API message.
 */
export function saveErrorMessage(error: Error): string {
	if (!(error instanceof ApiError)) {
		return "Failed to save the event";
	}
	const details = error.details as
		| { fieldErrors?: Record<string, string[]>; formErrors?: string[] }
		| undefined;
	const first =
		details?.formErrors?.[0] ??
		Object.entries(details?.fieldErrors ?? {})
			.map(([k, v]) => `${k}: ${v[0]}`)
			.at(0);
	return first ?? error.message;
}

/** Adds the typed tag (trimmed, without a trailing comma) unless it is empty, a duplicate or over the limit. */
export function withTag(tags: string[], draft: string): string[] {
	const tag = draft.trim().replace(TRAILING_COMMA_RE, "");
	return tag && !tags.includes(tag) && tags.length < MAX_EVENT_TAGS
		? [...tags, tag]
		: tags;
}

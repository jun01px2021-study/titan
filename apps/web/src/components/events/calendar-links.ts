/**
 * "Add to calendar" for an event page (#1059): a Google Calendar link, an
 * Outlook link and an .ics file (Apple Calendar and every other app), each
 * with the event's times in UTC so the calendar shows them in its own zone.
 * The .ics carries a reminder 30 minutes before, like the site's own.
 */

const DAY_MS = 86_400_000;
const FOLD = 73;
const NEWLINE_RE = /\r?\n/g;
const FILE_NAME_UNSAFE_RE = /[^\w -]+/g;

export interface CalendarEvent {
	allDay: boolean;
	description: string;
	/** When it is over (the API's `endsAt`). */
	endsAt: string;
	id: string;
	location: string;
	startAt: string;
	title: string;
	/** The event page, absolute. */
	url: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** 20261221T120000Z */
const utcStamp = (d: Date) =>
	`${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;

/** 20261221, the day as the event's start names it in UTC. */
const utcDay = (d: Date) =>
	`${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;

function span(e: CalendarEvent): { end: Date; start: Date } {
	const start = new Date(e.startAt);
	const end = new Date(e.endsAt);
	return {
		end: end > start ? end : new Date(start.getTime() + 3_600_000),
		start,
	};
}

const details = (e: CalendarEvent) =>
	[e.description.trim(), e.url].filter(Boolean).join("\n\n");

export function googleCalendarUrl(e: CalendarEvent): string {
	const { end, start } = span(e);
	const dates = e.allDay
		? `${utcDay(start)}/${utcDay(new Date(start.getTime() + DAY_MS))}`
		: `${utcStamp(start)}/${utcStamp(end)}`;
	return `https://calendar.google.com/calendar/render?${new URLSearchParams({
		action: "TEMPLATE",
		dates,
		details: details(e),
		location: e.location,
		text: e.title,
	})}`;
}

export function outlookCalendarUrl(e: CalendarEvent): string {
	const { end, start } = span(e);
	return `https://outlook.live.com/calendar/0/action/compose?${new URLSearchParams(
		{
			allday: e.allDay ? "true" : "false",
			body: details(e),
			enddt: end.toISOString(),
			location: e.location,
			path: "/calendar/action/compose",
			rru: "addevent",
			startdt: start.toISOString(),
			subject: e.title,
		}
	)}`;
}

/** Text as an .ics value: backslash, comma, semicolon and new lines escaped. */
const icsText = (value: string) =>
	value
		.replaceAll("\\", "\\\\")
		.replaceAll(";", "\\;")
		.replaceAll(",", "\\,")
		.replaceAll(NEWLINE_RE, "\\n");

/** Long lines folded as the format asks (a space starts each follow-on line). */
function fold(line: string): string {
	if (line.length <= FOLD) {
		return line;
	}
	const parts: string[] = [];
	for (let at = 0; at < line.length; at += FOLD) {
		parts.push((at === 0 ? "" : " ") + line.slice(at, at + FOLD));
	}
	return parts.join("\r\n");
}

export function icsFile(e: CalendarEvent, now = new Date()): string {
	const { end, start } = span(e);
	const when = e.allDay
		? [
				`DTSTART;VALUE=DATE:${utcDay(start)}`,
				`DTEND;VALUE=DATE:${utcDay(new Date(start.getTime() + DAY_MS))}`,
			]
		: [`DTSTART:${utcStamp(start)}`, `DTEND:${utcStamp(end)}`];
	const lines = [
		"BEGIN:VCALENDAR",
		"VERSION:2.0",
		"PRODID:-//titan.tf//Events//EN",
		"CALSCALE:GREGORIAN",
		"METHOD:PUBLISH",
		"BEGIN:VEVENT",
		`UID:${e.id}@titan.tf`,
		`DTSTAMP:${utcStamp(now)}`,
		...when,
		`SUMMARY:${icsText(e.title)}`,
		`DESCRIPTION:${icsText(details(e))}`,
		...(e.location ? [`LOCATION:${icsText(e.location)}`] : []),
		`URL:${e.url}`,
		"BEGIN:VALARM",
		"ACTION:DISPLAY",
		`DESCRIPTION:${icsText(e.title)}`,
		"TRIGGER:-PT30M",
		"END:VALARM",
		"END:VEVENT",
		"END:VCALENDAR",
	];
	return `${lines.map(fold).join("\r\n")}\r\n`;
}

/** Saves the event's .ics (Apple Calendar opens it; so does every other app). */
export function downloadIcs(e: CalendarEvent): void {
	const blob = new Blob([icsFile(e)], { type: "text/calendar;charset=utf-8" });
	const href = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = href;
	a.download = `${e.title.replaceAll(FILE_NAME_UNSAFE_RE, "").trim() || "event"}.ics`;
	document.body.append(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(href), 1000);
}

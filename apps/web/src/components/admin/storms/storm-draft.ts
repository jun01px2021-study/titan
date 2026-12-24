// What the staff page of the Overcharge Storms (#1973) works out before it
// draws, pure and unit tested: the typed settings and the hours on a clock.
import {
	STORM_LIMITS,
	type StormHour,
	type StormSettings,
} from "@hype/contracts/overcharge-storm";

export type StormNumber = keyof typeof STORM_LIMITS;

/** The form: numbers stay text while they are typed. */
export type StormDraft = Record<StormNumber, string> & { enabled: boolean };

export const draftOf = (settings: StormSettings): StormDraft => ({
	enabled: settings.enabled,
	gapMinutes: String(settings.gapMinutes),
	minutes: String(settings.minutes),
	perDay: String(settings.perDay),
});

const WHOLE = /^\d{1,4}$/u;

/** The number typed for `field`; null when it is none or out of its limits. */
export function draftNumber(field: StormNumber, text: string): number | null {
	const { max, min } = STORM_LIMITS[field];
	const value = WHOLE.test(text.trim()) ? Number(text) : Number.NaN;
	return value >= min && value <= max ? value : null;
}

/** The settings to save; null while a number is wrong. */
export function settingsOf(draft: StormDraft): StormSettings | null {
	const gapMinutes = draftNumber("gapMinutes", draft.gapMinutes);
	const minutes = draftNumber("minutes", draft.minutes);
	const perDay = draftNumber("perDay", draft.perDay);
	return gapMinutes === null || minutes === null || perDay === null
		? null
		: { enabled: draft.enabled, gapMinutes, minutes, perDay };
}

export const sameSettings = (a: StormSettings, b: StormSettings): boolean =>
	a.enabled === b.enabled &&
	a.gapMinutes === b.gapMinutes &&
	a.minutes === b.minutes &&
	a.perDay === b.perDay;

export interface ClockHour extends StormHour {
	/** When the hour starts on the viewer's clock: "05:00", "05:30" in India. */
	starts: string;
}

const DAY_MINUTES = 24 * 60;

/** The UTC hours on a clock `offset` minutes ahead of UTC, from midnight on. */
export function clockHours(
	hours: readonly StormHour[],
	offset: number
): ClockHour[] {
	const two = (n: number) => String(n).padStart(2, "0");
	return hours
		.map((row) => {
			const at =
				(((row.hour * 60 + offset) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
			return { ...row, starts: `${two(Math.floor(at / 60))}:${two(at % 60)}` };
		})
		.sort((a, b) => a.starts.localeCompare(b.starts));
}

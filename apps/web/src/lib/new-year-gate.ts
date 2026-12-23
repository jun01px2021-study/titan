/**
 * When the New Year chunk loads (#1540). This small file is all the site shell
 * carries: the calendar, the cities, the look and the fireworks are in
 * lib/new-year.ts and components/new-year, fetched only around the turn of the
 * year or for a `?new-year=` preview.
 */

/** `?new-year=2027` previews the look and the show (parseNewYearPreview). */
export const NEW_YEAR_QUERY = "new-year";
/** The previewed look lasts for the tab (sessionStorage). */
export const NEW_YEAR_PREVIEW_KEY = "new-year-preview";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/**
 * How long until 31 December starts somewhere on Earth, 0 while it is
 * 31 December or 1 January anywhere: from 30 Dec 10:00 UTC (UTC+14) to
 * 2 Jan 12:00 UTC (UTC-12).
 */
export function newYearWait(now: number): number {
	const year = new Date(now).getUTCFullYear();
	if (now < Date.UTC(year, 0, 2) + 12 * HOUR) {
		return 0;
	}
	return Math.max(0, Date.UTC(year + 1, 0, 1) - DAY - 14 * HOUR - now);
}

/** The preview this tab is in, as it was asked for, or null. */
export function readNewYearPreview(): string | null {
	try {
		return sessionStorage.getItem(NEW_YEAR_PREVIEW_KEY);
	} catch {
		return null;
	}
}

export function writeNewYearPreview(value: string | null) {
	try {
		if (value) {
			sessionStorage.setItem(NEW_YEAR_PREVIEW_KEY, value);
		} else {
			sessionStorage.removeItem(NEW_YEAR_PREVIEW_KEY);
		}
	} catch {
		// Storage blocked: the preview holds for this page only.
	}
}

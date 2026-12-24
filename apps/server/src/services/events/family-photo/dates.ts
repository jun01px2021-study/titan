// When the Titan Family Photo (#385) is: Friday to Sunday, ending on the last
// Sunday of the year, two sessions a day, so every part of the world has one
// at a fair hour. Times are UTC.
const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

const DECEMBER = 11;
const DAYS = 3;
const SESSION_HOURS = [12, 20] as const;
const SESSION_MS = HOUR_MS;
/** The first year the site adds the weekend by itself. */
const FIRST_YEAR = 2027;

/** The poll opens this long before the first session, and ends before it. */
export const POLL_OPENS_MS = 14 * DAY_MS;
export const POLL_ENDS_MS = 2 * DAY_MS;
/** With less time than this left there is no poll: staff choose the map. */
export const POLL_LEAST_MS = 3 * DAY_MS;

export interface PhotoSession {
	endAt: Date;
	startAt: Date;
}

const dayOf = (date: Date) => date.toISOString().slice(0, 10);

/** The Friday of the last weekend of `year`, as "2027-12-24". */
export function lastWeekendOf(year: number): string {
	const end = new Date(Date.UTC(year, DECEMBER, 31));
	const sunday = end.getTime() - end.getUTCDay() * DAY_MS;
	return dayOf(new Date(sunday - (DAYS - 1) * DAY_MS));
}

/** The six sessions of the weekend that starts on `day`. */
export function sessionsOf(day: string): PhotoSession[] {
	const midnight = Date.parse(`${day}T00:00:00Z`);
	return Array.from({ length: DAYS }, (_, index) => index).flatMap((index) =>
		SESSION_HOURS.map((hour) => {
			const start = midnight + index * DAY_MS + hour * HOUR_MS;
			return {
				endAt: new Date(start + SESSION_MS),
				startAt: new Date(start),
			};
		})
	);
}

/** When the first session of the weekend that starts on `day` begins. */
export const startOf = (day: string): Date =>
	new Date(Date.parse(`${day}T00:00:00Z`) + SESSION_HOURS[0] * HOUR_MS);

const addedOn = (year: number) => new Date(Date.UTC(year, DECEMBER, 1));

/** The weekend to add now: from 1 December until it begins. */
export function dueNow(now: Date): string | null {
	const year = now.getUTCFullYear();
	const day = lastWeekendOf(year);
	return year >= FIRST_YEAR && now >= addedOn(year) && now < startOf(day)
		? day
		: null;
}

/** The next weekend of the site's own calendar, and when it is added. */
export function nextWeekend(now: Date): { addedOn: string; day: string } {
	const thisYear = Math.max(now.getUTCFullYear(), FIRST_YEAR);
	const year = now < startOf(lastWeekendOf(thisYear)) ? thisYear : thisYear + 1;
	return { addedOn: dayOf(addedOn(year)), day: lastWeekendOf(year) };
}

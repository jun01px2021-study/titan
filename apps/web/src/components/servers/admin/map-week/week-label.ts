import { DAY_MS } from "@hype/contracts/utc-day";

const DAYS_TO_SUNDAY = 6;
const DAY = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "short",
	timeZone: "UTC",
});

/** The days of a week by its Monday: "21 Dec to 27 Dec". */
export function weekLabel(week: string): string {
	const monday = new Date(`${week}T00:00:00Z`);
	const sunday = new Date(monday.getTime() + DAYS_TO_SUNDAY * DAY_MS);
	return `${DAY.format(monday)} to ${DAY.format(sunday)}`;
}

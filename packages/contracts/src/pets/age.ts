// The age of a pet (#2017): the time since it hatched, whether it is still a
// baby, and its birthday once a year. Perks, levels and food are the
// same at every age, and no pet gets too old.
//
// Days and birthdays go by UTC, so the site and every game server say the same.
//
// Pure data and functions, no zod: web, native and the server import this file.

/** Days a pet is a baby after it hatched. */
export const PET_BABY_DAYS = 3;

const DAY_MS = 86_400_000;

/** When a pet that hatched at `born` is an adult. */
export const petGrownAt = (born: Date): Date =>
	new Date(born.getTime() + PET_BABY_DAYS * DAY_MS);

/**
 * Whether a pet is still a baby. `grownAt` is what its copy stores; the pets
 * from before ages have none and are adults.
 */
export const isBabyPet = (
	grownAt: Date | null | undefined,
	now: Date
): boolean => Boolean(grownAt && now.getTime() < grownAt.getTime());

const utcDay = (date: Date): number => Math.floor(date.getTime() / DAY_MS);

/** Days by the calendar (UTC) since it hatched, never below 0. */
export const petAgeDays = (born: Date, now: Date): number =>
	Math.max(0, utcDay(now) - utcDay(born));

/** Its birthday in `year`, at 00:00 UTC. One of 29 February has it on the 28th. */
function birthdayIn(born: Date, year: number): number {
	const month = born.getUTCMonth();
	const lastOfMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
	return Date.UTC(year, month, Math.min(born.getUTCDate(), lastOfMonth));
}

/** How many birthdays it had, today's too. */
export function petAgeYears(born: Date, now: Date): number {
	const year = now.getUTCFullYear();
	const had = now.getTime() >= birthdayIn(born, year) ? 0 : 1;
	return Math.max(0, year - born.getUTCFullYear() - had);
}

/** Whether today (UTC) is its birthday. The day it hatched is not one. */
export function isPetBirthday(born: Date, now: Date): boolean {
	const year = now.getUTCFullYear();
	const since = now.getTime() - birthdayIn(born, year);
	return year > born.getUTCFullYear() && since >= 0 && since < DAY_MS;
}

const counted = (count: number, one: string): string =>
	`${count} ${one}${count === 1 ? "" : "s"} old`;

/** "Hatched today", "12 days old", and from its first birthday "2 years old". */
export function petAgeText(born: Date, now: Date): string {
	const years = petAgeYears(born, now);
	if (years > 0) {
		return counted(years, "year");
	}
	const days = petAgeDays(born, now);
	return days === 0 ? "Hatched today" : counted(days, "day");
}

/** "12 days old, a baby", "1 year old, birthday today". */
export const petAgeWords = (
	{ born, grownAt }: { born: Date; grownAt?: Date | null },
	now: Date
): string =>
	[
		petAgeText(born, now),
		isBabyPet(grownAt, now) ? "a baby" : "",
		isPetBirthday(born, now) ? "birthday today" : "",
	]
		.filter(Boolean)
		.join(", ");

/** The day it has its birthday, "26 December". */
export const petBirthdayText = (born: Date): string =>
	born.toLocaleDateString("en-GB", {
		day: "numeric",
		month: "long",
		timeZone: "UTC",
	});

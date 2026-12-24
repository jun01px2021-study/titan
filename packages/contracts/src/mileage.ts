// Mileage (#326): loyalty points for days played on the Titan servers. The one
// place with the numbers: what a day and an anniversary pay, and what the
// rewards cost. The rules here are pure, the server applies them in
// apps/server/src/services/mileage.
//
// Not the same as the loyalty crests of Titan+ (./plus-loyalty), which count
// months of a paid subscription. Mileage is never paid for a purchase, never
// for being away, is no wallet currency, and cannot be traded, sold or turned
// into gems, credits or lucky coins.
import { findFlairItem } from "./flair-catalog";
import type { ItemQuality } from "./items";

export const MILEAGE = {
	/** Points for each year with Titan, on the anniversary of the join day. */
	anniversaryPerYear: 100,
	/** Days from the anniversary on in which a day played still earns it. */
	anniversaryWindowDays: 30,
	/** Years that raise the anniversary amount; later ones pay the same. */
	anniversaryYearsMax: 10,
	/** Minutes of play a UTC day needs to count. */
	dayMinutes: 15,
	/** Points for a UTC day played, once, however long the play was. */
	dayPoints: 10,
	/** The first UTC day that counts. Days before it are never paid by the site. */
	startDay: "2026-12-26",
} as const;

/** What a reward costs, by the quality of the look. */
export const MILEAGE_COSTS: Partial<Record<ItemQuality, number>> = {
	Common: 150,
	Epic: 1800,
	Legendary: 3650,
	Rare: 900,
	Uncommon: 300,
};

/** Looks of the Shop that Mileage can claim: a fixed list, nothing random. */
export const MILEAGE_REWARD_IDS = [
	"hat-bowler",
	"frame-scout",
	"plate-sandvich",
	"banner-dustbowl",
	"name-soldier",
	"frame-pyroland",
	"plate-2fort",
	"banner-upward",
	"name-engineer",
	"frame-medic",
	"plate-spycrab",
	"banner-sawmill",
	"effect-upward",
	"plate-engineer",
	"name-manor",
	"plate-australium",
] as const;

export interface MileageReward {
	cost: number;
	itemId: string;
}

/** The rewards with their cost, in the order of the page. */
export const MILEAGE_REWARDS: readonly MileageReward[] =
	MILEAGE_REWARD_IDS.flatMap((itemId) => {
		const quality = findFlairItem(itemId)?.quality;
		const cost = quality ? MILEAGE_COSTS[quality] : undefined;
		return cost ? [{ cost, itemId }] : [];
	});

export const findMileageReward = (itemId: string): MileageReward | undefined =>
	MILEAGE_REWARDS.find((reward) => reward.itemId === itemId);

/* ---------------------------------- days ---------------------------------- */

const DAY_MS = 86_400_000;

/** "2027-01-31" of a moment, in UTC. */
export const mileageDay = (at: Date): string => at.toISOString().slice(0, 10);

/** The UTC day `n` days after `day`. */
export const mileageDayPlus = (day: string, n: number): string =>
	mileageDay(new Date(Date.parse(`${day}T00:00:00.000Z`) + n * DAY_MS));

/** One day of stored play time (`GamePlaytimeDay`), in seconds. */
export interface PlayedDay {
	/** Seconds away from the keyboard; part of `total`. */
	afk?: number | null;
	blu?: number | null;
	red?: number | null;
	/** Red, Blu and spectator together. */
	total?: number | null;
}

/** Seconds that were really played: on a team, and not away. */
export const mileageSeconds = (day: PlayedDay): number =>
	Math.max(
		0,
		Math.min((day.red ?? 0) + (day.blu ?? 0), (day.total ?? 0) - (day.afk ?? 0))
	);

/** True when the day earns its points. */
export const countsForMileage = (day: PlayedDay): boolean =>
	mileageSeconds(day) >= MILEAGE.dayMinutes * 60;

/* ------------------------------ anniversaries ------------------------------ */

export interface MileageAnniversary {
	/** The UTC day of the anniversary. */
	day: string;
	years: number;
}

/** The anniversary in a year: 29 February falls on the 28th in other years. */
function anniversaryIn(joined: Date, year: number): MileageAnniversary {
	const monthDay = mileageDay(joined).slice(5);
	const leap = new Date(Date.UTC(year, 1, 29)).getUTCDate() === 29;
	const shown = monthDay === "02-29" && !leap ? "02-28" : monthDay;
	return { day: `${year}-${shown}`, years: year - joined.getUTCFullYear() };
}

const yearOf = (day: string): number => Number(day.slice(0, 4));

/** The anniversary a day played on `day` earns, or null outside its days. */
export function anniversaryOpenOn(
	joined: Date,
	day: string
): MileageAnniversary | null {
	const first = mileageDayPlus(day, 1 - MILEAGE.anniversaryWindowDays);
	const year = yearOf(day);
	return (
		[anniversaryIn(joined, year), anniversaryIn(joined, year - 1)].find(
			(a) =>
				a.years >= 1 &&
				a.day >= MILEAGE.startDay &&
				a.day >= first &&
				a.day <= day
		) ?? null
	);
}

/** The next anniversary after `day` that pays. */
export function nextAnniversary(joined: Date, day: string): MileageAnniversary {
	const from =
		day < MILEAGE.startDay ? mileageDayPlus(MILEAGE.startDay, -1) : day;
	let year = Math.max(yearOf(from), joined.getUTCFullYear() + 1);
	let next = anniversaryIn(joined, year);
	while (next.day <= from) {
		year += 1;
		next = anniversaryIn(joined, year);
	}
	return next;
}

/** What an anniversary pays. */
export const anniversaryPoints = (years: number): number =>
	Math.min(years, MILEAGE.anniversaryYearsMax) * MILEAGE.anniversaryPerYear;

/* ----------------------------------- due ----------------------------------- */

export interface MileageDue {
	/** The UTC day played, or the day of the anniversary. */
	day: string;
	/** Unique per player, so nothing is ever paid twice. */
	key: string;
	kind: "anniversary" | "day";
	points: number;
	years?: number;
}

/**
 * Everything the stored days earn, oldest first. One key per UTC day, and one
 * per calendar year for the anniversary, so a corrected join date never pays a
 * second one in the same year.
 */
export function mileageDue(
	days: readonly (PlayedDay & { day: string })[],
	joined: Date | null
): MileageDue[] {
	const due = new Map<string, MileageDue>();
	const played = days
		.filter((d) => d.day >= MILEAGE.startDay && countsForMileage(d))
		.map((d) => d.day)
		.sort();
	for (const day of played) {
		const key = `day:${day}`;
		due.set(key, { day, key, kind: "day", points: MILEAGE.dayPoints });
		const open = joined ? anniversaryOpenOn(joined, day) : null;
		const yearKey = open ? `anniversary:${yearOf(open.day)}` : "";
		if (open && !due.has(yearKey)) {
			due.set(yearKey, {
				day: open.day,
				key: yearKey,
				kind: "anniversary",
				points: anniversaryPoints(open.years),
				years: open.years,
			});
		}
	}
	return [...due.values()];
}

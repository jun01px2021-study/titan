import { defaultSantaSchedule } from "@hype/contracts/secret-santa-schedule";
import type { Route } from "next";

/**
 * The festive rows that lead the site navigation above Home in season
 * (#1334). They come back by themselves every year, from the date alone:
 *
 * - Secret Santa: from the day joining opens (1 Dec) until unopened gifts
 *   are delivered (late January), so players can still open their parcel.
 * - Advent calendar: 1 to 31 December, UTC (25 doors, then a week to look
 *   back at the keepsakes).
 */
export const FESTIVE_NAV_IDS = ["secret-santa", "advent"] as const;
export type FestiveNavId = (typeof FESTIVE_NAV_IDS)[number];

interface FestiveRow {
	href: Route;
	title: string;
}

export const FESTIVE_NAV: Record<FestiveNavId, FestiveRow> = {
	advent: { href: "/advent", title: "Advent Calendar" },
	"secret-santa": { href: "/secret-santa", title: "Secret Santa" },
};

/** Is the Secret Santa exchange of some year running at `now` (ms)? */
function santaRunning(now: number): boolean {
	const year = new Date(now).getUTCFullYear();
	// January still belongs to last December's exchange.
	return [year - 1, year].some((y) => {
		const schedule = defaultSantaSchedule(y);
		return (
			now >= Date.parse(schedule.signupOpensAt) &&
			now < Date.parse(schedule.deliverAt)
		);
	});
}

/** December, UTC. */
const inDecember = (now: number) => new Date(now).getUTCMonth() === 11;

/** The festive rows at `now` (ms), in nav order. */
export function festiveNavAt(now: number): FestiveNavId[] {
	return FESTIVE_NAV_IDS.filter((id) =>
		id === "secret-santa" ? santaRunning(now) : inDecember(now)
	);
}

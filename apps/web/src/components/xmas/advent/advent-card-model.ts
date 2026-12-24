// The home panel's Advent card (#996), as plain functions: how each door's
// tile looks, the viewer's current streak and the line about the next
// reward. No React, so the rules are tested on their own.
import type {
	AdventCalendarView,
	AdventDoor,
	AdventViewer,
} from "@hype/contracts/advent";
import { ADVENT_DOORS } from "@hype/contracts/advent-rules";

import { countLabel } from "@/lib/format";

import { lateReady } from "./copy";

/**
 * A door tile's look. "dig" is the snowed-in door the viewer can dig out
 * now. Signed out, every past door is only "past": opened, missed and
 * snowed in are about a viewer.
 */
export type TileLook =
	| "dig"
	| "future"
	| "late"
	| "missed"
	| "opened"
	| "past"
	| "ready"
	| "snowed"
	| "today";

export function tileLook(door: AdventDoor, signedIn: boolean): TileLook {
	if (!signedIn) {
		return door.state === "today" || door.state === "future"
			? door.state
			: "past";
	}
	return door.snowReady ? "dig" : door.state;
}

/** True when the viewer opened the door on its own UTC day (not later). */
const openedOnTime = (door: AdventDoor): boolean =>
	door.state === "opened" && door.openedAt?.slice(0, 10) === door.date;

/**
 * Doors opened in a row, each on its own day, up to today's door when it is
 * open, else up to yesterday's (today still counts as kept until it ends).
 * 0 when the run is broken or never started.
 */
export function currentStreak(
	doors: readonly AdventDoor[],
	today: number | null
): number {
	if (today === null) {
		return 0;
	}
	const byDay = new Map(doors.map((d) => [d.day, d]));
	const todayDoor = byDay.get(today);
	let day = todayDoor && openedOnTime(todayDoor) ? today : today - 1;
	let count = 0;
	for (let door = byDay.get(day); door && openedOnTime(door); ) {
		count += 1;
		day -= 1;
		door = byDay.get(day);
	}
	return count;
}

/** "1 door in a row", "5 doors in a row". */
export const streakText = (count: number): string =>
	`${count} ${count === 1 ? "door" : "doors"} in a row`;

/**
 * What the next door brings, from what the calendar says out loud: door
 * contents stay a secret until opened, but the last door's Titan+ is known
 * (lastDoorPlusMonths). Null when there is nothing more to tell.
 */
export function lastDoorLine(calendar: AdventCalendarView): string | null {
	const months = calendar.lastDoorPlusMonths;
	const last = calendar.doors.find((d) => d.day === ADVENT_DOORS);
	if (months <= 0 || !last || last.state === "opened") {
		return null;
	}
	const span = months === 1 ? "1 month" : `${months} months`;
	return `Door ${ADVENT_DOORS} also holds ${span} of Titan+.`;
}

/** The card's line about missed doors, or null when none is left to open late. */
export function lateLine(
	calendar: AdventCalendarView,
	viewer: AdventViewer
): string | null {
	const late = calendar.doors.filter((d) => d.state === "late").length;
	if (late === 0) {
		return null;
	}
	return lateReady(viewer)
		? "You can open a missed door late now."
		: `${countLabel(late, "missed door")} can still be opened late.`;
}

/** The door after today's, or null when today's is the last. */
export function nextDoorDay(calendar: AdventCalendarView): number | null {
	if (!calendar.nextDoorAt) {
		return null;
	}
	return calendar.today === null ? 1 : calendar.today + 1;
}

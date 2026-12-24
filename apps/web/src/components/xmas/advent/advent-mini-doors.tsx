import type {
	AdventCalendarView,
	AdventDoor,
	AdventViewer,
} from "@hype/contracts/advent";
import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";

import { utcDayLabel } from "../shared/season";
import { type TileLook, tileLook } from "./advent-card-model";
import { doorLabel } from "./copy";

/**
 * Each look in the calendar's palette (shared/season.ts XMAS): green for an
 * opened door, window light for today's, snow for a snowed-in one. The hex
 * colours read on both themes; the quiet looks use the site's tokens.
 */
export const TILE_TONE: Record<TileLook, string> = {
	dig: "bg-[#eef3fb] text-[#16284f] ring-2 ring-[#ffd166] ring-inset",
	future: "bg-foreground/[0.07] text-foreground/75",
	late: "bg-foreground/[0.05] text-foreground/80 ring-1 ring-foreground/25 ring-inset",
	missed: "bg-foreground/[0.03] text-muted-foreground/70 line-through",
	opened: "bg-[#1f6b4c] text-white",
	past: "bg-foreground/[0.03] text-muted-foreground/70",
	ready:
		"bg-[#ffd166] text-[#4a2c0b] shadow-[0_0_0_3px_rgba(255,209,102,0.35)]",
	snowed: "bg-[#cdd9ec] text-[#16284f]/70",
	today:
		"bg-foreground/[0.07] text-foreground ring-2 ring-[#f0a53a] ring-inset",
};

/** The calendar page with one door picked. */
export const adventDoorHref = (day: number) => `/advent?door=${day}` as Route;

function tileName(door: AdventDoor, viewer: AdventViewer | null): string {
	if (viewer) {
		return doorLabel(door, viewer);
	}
	const base = `Door ${door.day}, ${utcDayLabel(door.date)}`;
	if (door.state === "today") {
		return `${base}, today`;
	}
	return door.state === "future" ? `${base}, not open yet` : base;
}

/**
 * The 25 doors as a small grid of numbered tiles, each a link to that door
 * on the calendar page. Signed out it shows only which day is today.
 */
export function AdventMiniDoors({
	calendar,
	viewer,
}: {
	calendar: AdventCalendarView;
	viewer: AdventViewer | null;
}) {
	return (
		<ol aria-label="Advent doors" className="grid grid-cols-9 gap-1">
			{calendar.doors.map((door) => (
				<li key={door.day}>
					<Link
						aria-current={door.day === calendar.today ? "date" : undefined}
						aria-label={tileName(door, viewer)}
						className={cn(
							"grid aspect-square place-items-center rounded-md font-bold text-[11px] tabular-nums outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:hover:scale-100",
							TILE_TONE[tileLook(door, viewer !== null)]
						)}
						href={adventDoorHref(door.day)}
					>
						{door.day}
					</Link>
				</li>
			))}
		</ol>
	);
}

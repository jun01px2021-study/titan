"use client";

import { useHydrated } from "@/hooks/use-hydrated";
import { useViewerZone } from "@/hooks/use-viewer-zone";
import { formatDateTimeZoned } from "@/lib/format";
import { zonedFormat } from "@/lib/zone";

import { dayLabel, utcLabel } from "./format";

const DAY = zonedFormat("en-US", {
	day: "numeric",
	month: "short",
	weekday: "short",
});

export interface MomentLabels {
	/** "Thu, Mar 4": the day of `iso` in the player's zone. */
	day: (iso: string) => string;
	/** "Mar 4, 2027, 8:00 PM SGT": the moment in the player's zone. */
	moment: (iso: string) => string;
}

const UTC_LABELS: MomentLabels = { day: dayLabel, moment: utcLabel };
const byZone = new Map<string, MomentLabels>();

/**
 * One set of labels per zone: a new zone gives a new object, so what the React
 * Compiler kept from the old one is drawn again (#1476).
 */
function zonedLabels(zone: string): MomentLabels {
	let labels = byZone.get(zone);
	if (!labels) {
		labels = {
			day: (iso) => DAY.format(new Date(iso)),
			moment: (iso) => formatDateTimeZoned(iso),
		};
		byZone.set(zone, labels);
	}
	return labels;
}

/**
 * Store moments for players in their own time zone (#960). The server render
 * and hydration print UTC ("Mar 4, 2027, 12:00 UTC"), so the markup matches;
 * the player's zone follows once the page runs, and again when they change it.
 */
export function useMomentLabels(): MomentLabels {
	const hydrated = useHydrated();
	// Draw again when the account's or the browser's zone changes.
	const zone = useViewerZone();
	return hydrated ? zonedLabels(zone) : UTC_LABELS;
}

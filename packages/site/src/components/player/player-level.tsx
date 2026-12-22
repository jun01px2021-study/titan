"use client";

import { cn } from "@hype/ui/lib/utils";

import { CareerLevelChip } from "@/components/rebirth/career-level-chip";
import { PlayerMarks } from "@/components/social/player-marks";
import { usePlayerLevel } from "./player-levels";

/**
 * The career level next to a player's name, in the site's one level display.
 * Give it the level when the row's data has it; without one it is read by
 * `steamId`, together with the levels of the other rows (player-levels.ts).
 * A player with no level to show gets nothing.
 *
 * The Contributor mark and the guild tag come after it (#766), read with the
 * levels, so a list never fetches them itself. The tag is no link here: most
 * rows are one already. `marks="icon"` keeps only the guild's emblem, for a
 * tile or a narrow list; false is for a row that draws the marks from its own
 * data and for a guild's own pages, where everyone has the same tag.
 *
 * It never shrinks: the name beside it is what gets cut with "…" on a phone.
 * With `drop` (a phone row where the name wins, #766) it is the other way
 * round: it gives up the number, then the badge (`CareerLevelChip`).
 */
export function PlayerLevel({
	className,
	drop = false,
	level,
	marks = true,
	rebirths,
	steamId,
}: {
	className?: string;
	drop?: boolean;
	level?: number | null;
	marks?: boolean | "icon";
	rebirths?: number | null;
	steamId?: string | null;
}) {
	const known = typeof level === "number";
	const read = usePlayerLevel(known && !marks ? null : steamId);
	const shown = known ? { level, rebirths } : read;
	if (shown === undefined) {
		// The room of a two-digit level, so the row does not move when it comes.
		return (
			<span
				aria-hidden="true"
				className={cn(
					"inline-block h-4 w-8 shrink-0",
					drop && "max-sm:min-w-0 max-sm:shrink",
					className
				)}
			/>
		);
	}
	if (!shown) {
		return null;
	}
	const chip = (
		<CareerLevelChip
			className={marks ? undefined : className}
			drop={drop}
			level={shown.level}
			rebirths={shown.rebirths}
			steamId={steamId}
		/>
	);
	return marks ? (
		<span
			className={cn("inline-flex shrink-0 items-center gap-1.5", className)}
		>
			{chip}
			{read ? (
				<PlayerMarks icon={marks === "icon"} link={false} player={read} />
			) : null}
		</span>
	) : (
		chip
	);
}

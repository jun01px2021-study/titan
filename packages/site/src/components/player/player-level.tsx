"use client";

import { roleMarkOf } from "@hype/contracts/role-marks";
import { cn } from "@hype/ui/lib/utils";

import { CareerLevelChip } from "@/components/rebirth/career-level-chip";
import { PlayerMarks } from "@/components/social/player-marks";
import { RoleMark } from "@/components/social/role-mark";
import { type LevelTag, usePlayerLevel } from "./player-levels";

/** The staff or Titan+ symbol of what was read; nothing for other players. */
function RoleSymbol({
	className,
	tag,
}: {
	className?: string;
	tag: LevelTag | null | undefined;
}) {
	return tag?.badge ? (
		<RoleMark className={className} kind={roleMarkOf(tag.badge)} />
	) : null;
}

/**
 * Which marks stand beside the name (#766): true for the Contributor mark and
 * the guild tag, "icon" for the guild's emblem without its letters (a tile or
 * a narrow list), "contributor" for no guild tag (a guild's own pages, where
 * everyone has the same one).
 */
type Marks = boolean | "contributor" | "icon";

/** The marks of what was read. The tag is no <a>: most rows are a link. */
export function ReadMarks({ marks, tag }: { marks: Marks; tag: LevelTag }) {
	return (
		<PlayerMarks
			icon={marks === "icon"}
			link={false}
			player={marks === "contributor" ? { contributor: tag.contributor } : tag}
		/>
	);
}

/**
 * Only the staff or Titan+ symbol beside a name (#1502), for a row that shows
 * the level elsewhere, and with `marks` the Contributor mark and the guild tag
 * after it. Read by `steamId` with the levels of the other rows.
 */
export function PlayerRole({
	className,
	marks = false,
	steamId,
}: {
	className?: string;
	marks?: Marks;
	steamId?: string | null;
}) {
	const tag = usePlayerLevel(steamId);
	if (!(marks && (tag?.contributor || tag?.guild))) {
		return <RoleSymbol className={className} tag={tag} />;
	}
	return (
		<span
			className={cn(
				"inline-flex shrink-0 items-center gap-1 empty:hidden",
				className
			)}
		>
			<RoleSymbol tag={tag} />
			<ReadMarks marks={marks} tag={tag} />
		</span>
	);
}

/**
 * The career level next to a player's name, in the site's one level display.
 * Give it the level when the row's data has it; without one it is read by
 * `steamId`, together with the levels of the other rows (player-levels.ts).
 * A player with no level to show gets nothing.
 *
 * The staff or Titan+ symbol comes before it (#1502), read with the levels;
 * `symbol` is false for a row that draws it from its own data.
 *
 * The Contributor mark and the guild tag come after it (#766), read with the
 * levels, so a list never fetches them itself. `marks` picks which (see
 * `Marks`); false is for a row that draws them from its own data.
 *
 * `brief` is for a row about something else (a notification, #1662): only the
 * role symbol and the level, no other mark.
 *
 * It never shrinks: the name beside it is what gets cut with "…" on a phone.
 */
export function PlayerLevel({
	brief = false,
	className,
	level,
	marks = true,
	rebirths,
	steamId,
	symbol = true,
}: {
	brief?: boolean;
	className?: string;
	level?: number | null;
	marks?: Marks;
	rebirths?: number | null;
	steamId?: string | null;
	symbol?: boolean;
}) {
	const known = typeof level === "number";
	const read = usePlayerLevel(known && !(marks || symbol) ? null : steamId);
	const shown = known ? { level, rebirths } : read;
	if (shown === undefined) {
		// The room of a two-digit level, so the row does not move when it comes.
		return (
			<span
				aria-hidden="true"
				className={cn("inline-block h-4 w-8 shrink-0", className)}
			/>
		);
	}
	if (!shown) {
		return null;
	}
	const chip = (
		<CareerLevelChip
			className={marks ? undefined : className}
			level={shown.level}
			rebirthMark={!brief}
			rebirths={shown.rebirths}
			steamId={steamId}
		/>
	);
	return marks ? (
		<span
			className={cn("inline-flex shrink-0 items-center gap-1.5", className)}
		>
			{symbol ? <RoleSymbol tag={read} /> : null}
			{chip}
			{read && !brief ? <ReadMarks marks={marks} tag={read} /> : null}
		</span>
	) : (
		<>
			{symbol ? <RoleSymbol tag={read} /> : null}
			{chip}
		</>
	);
}

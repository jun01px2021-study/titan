// The players of a run on the MvM records pages, with TF2's own class icons.
import type { MissionTimePlayer } from "@hype/contracts/mission-times";
import { GiftIcon, StarIcon } from "lucide-react";
import type { ReactNode } from "react";

import { ClassIcon } from "@/components/core/class-icon";
import { countLabel } from "@/lib/format";

import { afkText, isNamed, joinedMidway } from "./mission-times";
import { PlayerCell, SteamName } from "./player-cell";

/** Icons next to a name before the rest is a number. */
const FEW = 3;

/** The classes somebody had; nothing when they were not saved. */
export function ClassIcons({
	classes = [],
	max = classes.length,
}: {
	classes?: MissionTimePlayer["classes"];
	/** More than this end in "+2". */
	max?: number;
}) {
	if (classes.length === 0) {
		return null;
	}
	const more = classes.length - max;
	return (
		<span className="inline-flex shrink-0 items-center gap-0.5">
			{classes.slice(0, max).map((name) => (
				<ClassIcon className="size-4" key={name} named tfClass={name} />
			))}
			{more > 0 ? (
				<span className="text-muted-foreground text-xs">+{more}</span>
			) : null}
		</span>
	);
}

/** One player: picture and name, their classes, time away, and a note under it. */
export function TeamMember({
	fewIcons = false,
	me,
	member: { afk, classes, player, steamId },
	note,
}: {
	/** For a narrow place: the first classes only. */
	fewIcons?: boolean;
	me: string | null;
	member: Pick<MissionTimePlayer, "afk" | "classes" | "player" | "steamId">;
	note?: ReactNode;
}) {
	return (
		<>
			<div className="flex min-w-0 items-center gap-2">
				{player ? <PlayerCell player={player} showLevel={false} /> : null}
				{player ? null : (
					<span className="min-w-0 truncate text-muted-foreground">
						{isNamed({ player, steamId }) ? (
							<SteamName name={steamId} steamId={steamId} />
						) : (
							"Unknown player"
						)}
					</span>
				)}
				{me === steamId ? (
					<span className="shrink-0 rounded-full bg-brand px-1.5 py-0.5 font-bold text-[10px] text-brand-foreground uppercase leading-none">
						You
					</span>
				) : null}
				<ClassIcons classes={classes} max={fewIcons ? FEW : undefined} />
				{afk ? (
					<span className="shrink-0 rounded-full bg-foreground/10 px-1.5 py-0.5 font-bold text-[10px] text-foreground leading-none">
						AFK
					</span>
				) : null}
			</div>
			{afk ? (
				<span className="block text-muted-foreground text-xs">
					{afkText(afk)}
				</span>
			) : null}
			{note ? (
				<span className="block text-muted-foreground text-xs">{note}</span>
			) : null}
		</>
	);
}

/**
 * The team at the finish: side by side, one below the other on a phone.
 * Someone who joined midway stays listed, with the waves they played. The
 * column must not wrap: a wrapping one is as wide as its longest name.
 */
export function Team({
	me,
	players,
	waves,
}: {
	me: string | null;
	players: MissionTimePlayer[];
	/** Waves of the run; left out for a single wave. */
	waves?: number;
}) {
	const named = players.filter(isNamed);
	const nameless = players.length - named.length;
	return (
		<ul className="flex flex-wrap gap-x-4 gap-y-1 max-sm:flex-col max-sm:flex-nowrap">
			{named.map((member) => (
				<li className="min-w-0 sm:max-w-72" key={member.steamId}>
					<TeamMember
						fewIcons
						me={me}
						member={member}
						note={joinedMidway(member, waves)}
					/>
				</li>
			))}
			{nameless > 0 ? (
				<li className="text-muted-foreground">
					{countLabel(nameless, "unknown player")}
				</li>
			) : null}
		</ul>
	);
}

/** What a run gave a player and for what, "New PR, 12.4 s faster: +500 XP". */
export function Earned({ rewards = [] }: { rewards?: string[] }) {
	if (rewards.length === 0) {
		return null;
	}
	return (
		<ul aria-label="Rewards" className="mt-1 space-y-0.5 text-xs">
			{rewards.map((line) => (
				<li className="flex gap-1.5" key={line}>
					<GiftIcon
						aria-hidden
						className="mt-0.5 size-3 shrink-0 text-brand-text"
					/>
					<span className="min-w-0 break-words">{line}</span>
				</li>
			))}
		</ul>
	);
}

export function Stars({ stars }: { stars: number }) {
	return (
		<span className="inline-flex items-center gap-1">
			{stars}
			<StarIcon aria-hidden className="size-3.5 fill-current text-brand-text" />
			<span className="sr-only">{stars === 1 ? "star" : "stars"}</span>
		</span>
	);
}

"use client";

import { shelfSlots, UNLOCKS } from "@hype/contracts/guilds-rules";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { LockIcon } from "lucide-react";
import { useState } from "react";
import { LevelNum } from "@/components/core/num";
import { Panel } from "../parts";
import type { GuildFlag, Trophy } from "../types";
import { TROPHY_NAMES } from "./trophy-names";
import { TrophyButton, TrophyViewer } from "./trophy-viewer";

const PLANK = "border-foreground/20 border-b-[5px]";

/** Places a row holds on a wide screen; without levels rows fill up to it. */
const OPEN_SHELF = 8;

/**
 * What the guild has won, as 3D objects standing on a shelf: weekly podium
 * trophies, Rival Cups, gold contracts, season wreaths. A click opens one big
 * to turn it round. Looks only.
 * Empty places are dashed. With guild levels the shelf has `shelfSlots`
 * places, the next place a level unlocks is shown locked, and a button shows
 * the trophies that have no place yet; without them (`level` null) every trophy stands and the row is filled up with dashes.
 */
export function TrophyShelf({
	className,
	flag,
	level,
	trophies,
}: {
	className?: string;
	/** The guild, engraved on its trophies. */
	flag: GuildFlag;
	level: number | null;
	trophies: Trophy[];
}) {
	const [open, setOpen] = useState<string | null>(null);
	const [all, setAll] = useState(false);
	const slots =
		level === null
			? Math.ceil(Math.max(trophies.length, 1) / OPEN_SHELF) * OPEN_SHELF
			: shelfSlots(level);
	const shown = all ? trophies : trophies.slice(0, slots);
	const empty = Math.max(0, slots - shown.length);
	const more =
		level === null
			? undefined
			: UNLOCKS.find((u) => u.kind === "shelf" && u.level > level);
	const won = `${trophies.length} won`;
	return (
		<Panel
			aside={
				level === null
					? won
					: `${trophies.length > 0 ? `${won} · ` : ""}${slots} places`
			}
			className={className}
			id="trophies"
			title="Trophy shelf"
		>
			<ul className="grid grid-cols-4 gap-y-4 sm:grid-cols-8">
				{shown.map((trophy) => (
					<li className="min-w-0 text-center" key={trophy.id}>
						<div className={cn("flex h-20 items-end justify-center", PLANK)}>
							<TrophyButton
								className="-mb-0.5 h-[77px] w-[66px]"
								flag={flag}
								onOpen={setOpen}
								trophy={trophy}
							/>
						</div>
						<p className="mt-1.5 text-balance px-0.5 font-semibold text-xs leading-tight">
							<span className="sr-only">{TROPHY_NAMES[trophy.kind]}, </span>
							{trophy.label}
						</p>
						<p className="mt-0.5 truncate px-0.5 text-[11px] text-muted-foreground">
							{trophy.note}
						</p>
					</li>
				))}
				{Array.from({ length: empty }, (_, i) => (
					<li
						aria-hidden="true"
						className="min-w-0"
						// biome-ignore lint/suspicious/noArrayIndexKey: identical empty places.
						key={`empty-${i}`}
					>
						<div
							className={cn("flex h-20 items-end justify-center pb-1", PLANK)}
						>
							<span className="h-12 w-10 rounded-md border border-foreground/25 border-dashed" />
						</div>
					</li>
				))}
				{more ? (
					<li className="min-w-0 text-center">
						<div
							className={cn("flex h-20 items-end justify-center pb-1", PLANK)}
						>
							<span className="flex h-12 w-10 items-center justify-center rounded-md bg-tint-strong">
								<LockIcon aria-hidden="true" className="size-3.5" />
							</span>
						</div>
						<p className="mt-1.5 text-muted-foreground text-xs">
							Level <LevelNum value={more.level} />
						</p>
					</li>
				) : null}
			</ul>
			{trophies.length === 0 ? (
				<p className="mt-4 text-muted-foreground text-sm">
					Nothing yet. Beat a rival, reach gold on a contract or finish a week
					in the top three.
				</p>
			) : null}
			{trophies.length > slots ? (
				<Button
					aria-expanded={all}
					className="mt-3"
					onClick={() => setAll(!all)}
					size="sm"
					variant="secondary"
				>
					{all ? "Show less" : `Show all ${trophies.length}`}
				</Button>
			) : null}
			<TrophyViewer
				flag={flag}
				onSelect={setOpen}
				open={open}
				trophies={shown}
			/>
		</Panel>
	);
}

"use client";

import {
	MISSION_TIER_LABELS,
	missionsOn,
	type PoolMap,
	type PoolMapFlag,
	type PoolMission,
	poolEntryKey,
} from "@hype/contracts/staff-map-pools";
import { Button } from "@hype/ui/components/button";
import { Switch } from "@hype/ui/components/switch";
import { cn } from "@hype/ui/lib/utils";
import { ChevronDownIcon, XIcon } from "lucide-react";
import { type PointerEvent, type ReactNode, useId, useState } from "react";

import type { RowDrag } from "@/hooks/use-row-drag";
import { countLabel } from "@/lib/format";

import { MapFlagPills } from "./pool-map-flags";
import { ROW_BUTTON, RowPlace } from "./row-place";

const missionDetail = ({ tier, waves }: PoolMission) =>
	waves > 0
		? `${MISSION_TIER_LABELS[tier]}, ${countLabel(waves, "wave")}`
		: MISSION_TIER_LABELS[tier];

/** The missions of one map, each with its switch. */
function Missions({
	missions,
	on,
	canEdit,
	onSwitch,
}: {
	missions: readonly PoolMission[];
	/** Those that are on. */
	on: readonly PoolMission[];
	canEdit: boolean;
	onSwitch: (missions: string[], on: boolean) => void;
}) {
	const id = useId();
	return (
		<div className="pr-2 pb-3 pl-3 md:pl-20">
			<ul className="rounded-lg bg-tint px-3 py-1">
				{missions.map((mission) => {
					const switchId = `${id}-${mission.name}`;
					return (
						<li
							className="flex min-h-11 items-center justify-between gap-3 py-1"
							key={mission.name}
						>
							<label className="min-w-0 flex-1 text-sm" htmlFor={switchId}>
								<span className="block break-words font-medium">
									{mission.label}
								</span>
								<span className="block text-muted-foreground text-xs tabular-nums">
									{missionDetail(mission)}
								</span>
							</label>
							<Switch
								checked={on.includes(mission)}
								disabled={!canEdit}
								id={switchId}
								onCheckedChange={(next) => onSwitch([mission.name], next)}
							/>
						</li>
					);
				})}
			</ul>
			{canEdit && on.length < missions.length ? (
				<Button
					className="mt-2"
					onClick={() =>
						onSwitch(
							missions.map((mission) => mission.name),
							true
						)
					}
					size="sm"
					variant="outline"
				>
					Turn all on
				</Button>
			) : null}
		</div>
	);
}

/** The map's name; on an MvM map it opens the missions. */
function MapName({
	detail,
	flags,
	map,
	missions,
	on,
	open,
	panelId,
	pills,
	onToggle,
}: {
	detail: string;
	flags: readonly PoolMapFlag[];
	map: string;
	missions: number;
	on: number;
	open: boolean;
	panelId: string;
	pills: ReactNode;
	onToggle: () => void;
}) {
	if (missions === 0) {
		return (
			<div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 px-1 py-1.5">
				<span className="break-all font-medium text-sm">{map}</span>
				{detail ? (
					<span className="break-words text-muted-foreground text-xs">
						{detail}
					</span>
				) : null}
				{pills}
				<MapFlagPills flags={flags} />
			</div>
		);
	}
	return (
		<button
			aria-controls={panelId}
			aria-expanded={open}
			className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
			onClick={onToggle}
			type="button"
		>
			<span className="min-w-0 flex-1">
				<span className="block break-all font-medium text-sm">{map}</span>
				{detail ? (
					<span className="block break-words text-muted-foreground text-xs">
						{detail}
					</span>
				) : null}
				<span
					className={cn(
						"block text-xs tabular-nums",
						on < missions ? "text-warning" : "text-muted-foreground"
					)}
				>
					{on} of {countLabel(missions, "mission")} on
				</span>
				{pills || flags.length > 0 ? (
					<span className="mt-1 flex flex-wrap gap-1">
						{pills}
						<MapFlagPills flags={flags} />
					</span>
				) : null}
			</span>
			<ChevronDownIcon
				aria-hidden
				className={cn(
					"size-4 shrink-0 text-muted-foreground transition-transform",
					open && "rotate-180"
				)}
			/>
		</button>
	);
}

/** One map of a pool: grip, place, name, missions and remove (or a menu). */
export function PoolMapRow({
	detail,
	entry,
	flags,
	menu,
	missions,
	pills = null,
	place,
	canEdit,
	canDrag,
	drag,
	onGrab,
	onPlace,
	onRemove,
	onStep,
	onSwitch,
}: {
	/** The line under the name; its group when left out. */
	detail?: string;
	entry: PoolMap;
	/** What the map lacks to be played. */
	flags: readonly PoolMapFlag[];
	/** In place of the remove button. */
	menu?: ReactNode;
	missions: readonly PoolMission[];
	/** Shown before the flags. */
	pills?: ReactNode;
	/** Where it is in the pool, from 1. */
	place: number;
	canEdit: boolean;
	/** Off while the list is filtered: the neighbours are not all there. */
	canDrag: boolean;
	drag: RowDrag | null;
	onGrab: (event: PointerEvent<HTMLElement>) => void;
	onPlace: () => void;
	onRemove?: () => void;
	onStep: (by: -1 | 1) => void;
	onSwitch: (missions: string[], on: boolean) => void;
}) {
	const [open, setOpen] = useState(false);
	const panelId = useId();
	const { map } = entry;
	const on = missionsOn(missions, entry.offMissions);
	return (
		<li
			className={cn(
				"relative rounded-lg",
				drag ? "z-10 bg-muted shadow-lg" : "hover:bg-tint"
			)}
			data-row={poolEntryKey(entry)}
			style={drag ? { transform: `translateY(${drag.dy}px)` } : undefined}
		>
			<div className="flex min-h-12 items-center gap-1">
				<RowPlace
					canDrag={canDrag}
					canEdit={canEdit}
					name={map}
					onGrab={onGrab}
					onPlace={onPlace}
					onStep={onStep}
					place={place}
				/>
				<MapName
					detail={detail ?? entry.group}
					flags={flags}
					map={map}
					missions={missions.length}
					on={on.length}
					onToggle={() => setOpen(!open)}
					open={open}
					panelId={panelId}
					pills={pills}
				/>
				{canEdit ? menu : null}
				{canEdit && onRemove ? (
					<button
						aria-label={`Remove ${map}`}
						className={ROW_BUTTON}
						onClick={onRemove}
						type="button"
					>
						<XIcon aria-hidden className="size-4" />
					</button>
				) : null}
			</div>
			{missions.length > 0 ? (
				<div hidden={!open} id={panelId}>
					{open ? (
						<Missions
							canEdit={canEdit}
							missions={missions}
							on={on}
							onSwitch={onSwitch}
						/>
					) : null}
				</div>
			) : null}
		</li>
	);
}

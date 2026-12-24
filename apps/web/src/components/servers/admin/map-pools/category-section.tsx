"use client";

import { heldMap } from "@hype/contracts/held-maps";
import {
	type MapPoolCatalog,
	missionsOf,
	type PoolMap,
	poolEntryKey,
	poolMapFlags,
} from "@hype/contracts/staff-map-pools";
import { Button } from "@hype/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@hype/ui/components/dropdown-menu";
import { cn } from "@hype/ui/lib/utils";
import { ChevronDownIcon, EllipsisIcon } from "lucide-react";
import { type PointerEvent, type ReactNode, useId, useRef } from "react";

import { StatusPill } from "@/components/admin/kit/status-pill";
import { type RowDrag, useRowDrag } from "@/hooks/use-row-drag";

import { type CategoryRows, categoryLine, entryLine } from "./multimod-draft";
import { PoolMapRow } from "./pool-map-row";
import { DropLine, RowPlace } from "./row-place";

/** What staff can do with a map of a category. */
export interface EntryActions {
	onEdit: (entry: PoolMap) => void;
	/** `keys`: the maps of the category, in order. */
	onMove: (entry: PoolMap, keys: string[], to: number) => void;
	/** Ask for a number to move it to. */
	onPlace: (entry: PoolMap, keys: string[]) => void;
	/** Null while there is no other category to put it in. */
	onPut: ((entry: PoolMap) => void) | null;
	onRemove: (entry: PoolMap) => void;
	onSwitch: (entry: PoolMap) => void;
	onSwitchMissions: (entry: PoolMap, missions: string[], on: boolean) => void;
}

/** The "more" menu at the end of a row. */
export function RowMenu({
	children,
	label,
}: {
	children: ReactNode;
	label: string;
}) {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<Button
						aria-label={label}
						className="size-11 shrink-0 text-muted-foreground md:size-9"
						size="icon"
						variant="ghost"
					/>
				}
			>
				<EllipsisIcon aria-hidden />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-52">
				{children}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

function EntryMenu({
	actions,
	entry,
	held,
}: {
	actions: EntryActions;
	entry: PoolMap;
	held: boolean;
}) {
	const { onPut } = actions;
	return (
		<RowMenu label={`More for ${entry.map}`}>
			<DropdownMenuItem onClick={() => actions.onEdit(entry)}>
				Note and options
			</DropdownMenuItem>
			{held && entry.off ? null : (
				<DropdownMenuItem onClick={() => actions.onSwitch(entry)}>
					{entry.off ? "Switch on" : "Switch off"}
				</DropdownMenuItem>
			)}
			{onPut ? (
				<DropdownMenuItem onClick={() => onPut(entry)}>
					Move or copy to a category
				</DropdownMenuItem>
			) : null}
			<DropdownMenuSeparator />
			<DropdownMenuItem
				onClick={() => actions.onRemove(entry)}
				variant="destructive"
			>
				Remove
			</DropdownMenuItem>
		</RowMenu>
	);
}

function EntryPills({ held, off }: { held: boolean; off: boolean }) {
	return (
		<>
			{off ? <StatusPill>Off</StatusPill> : null}
			{held ? <StatusPill tone="bad">On hold</StatusPill> : null}
		</>
	);
}

/** The maps of an open category, in the order of the vote. */
export function CategoryMaps({
	actions,
	canEdit,
	catalog,
	label,
	rows: { maps, shown },
}: {
	actions: EntryActions;
	canEdit: boolean;
	catalog: MapPoolCatalog;
	label: string;
	rows: CategoryRows;
}) {
	const list = useRef<HTMLUListElement>(null);
	const keys = maps.map(poolEntryKey);
	const move = (key: string, to: number) => {
		const entry = maps[keys.indexOf(key)];
		if (entry && to >= 0 && to < keys.length) {
			actions.onMove(entry, keys, to);
		}
	};
	const { drag, start } = useRowDrag(list, keys, move);
	if (maps.length === 0) {
		return (
			<p className="px-3 pb-3 text-muted-foreground text-sm">
				No maps in this category yet.
			</p>
		);
	}
	const whole = shown.length === maps.length;
	return (
		<ul aria-label={label} className="relative pb-2 md:pl-6" ref={list}>
			{shown.map((entry) => {
				const key = poolEntryKey(entry);
				const place = keys.indexOf(key);
				const held = heldMap(entry.map) !== null;
				return (
					<PoolMapRow
						canDrag={canEdit && whole && maps.length > 1}
						canEdit={canEdit}
						detail={entryLine(entry)}
						drag={drag?.id === key ? drag : null}
						entry={entry}
						flags={poolMapFlags(catalog, entry.map)}
						key={key}
						menu={<EntryMenu actions={actions} entry={entry} held={held} />}
						missions={missionsOf(catalog, entry.map)}
						onGrab={start(key)}
						onPlace={() => actions.onPlace(entry, keys)}
						onStep={(by) => move(key, place + by)}
						onSwitch={(missions, on) =>
							actions.onSwitchMissions(entry, missions, on)
						}
						pills={
							held || entry.off ? (
								<EntryPills held={held} off={entry.off ?? false} />
							) : null
						}
						place={place + 1}
					/>
				);
			})}
			{drag && drag.line !== null ? <DropLine top={drag.line} /> : null}
		</ul>
	);
}

/** The front of a category, and how it is dragged. */
interface CategoryPlace {
	canDrag: boolean;
	drag: RowDrag | null;
	onGrab: (event: PointerEvent<HTMLElement>) => void;
	onPlace: () => void;
	onStep: (by: -1 | 1) => void;
	place: number;
}

/** One category: its place, name and menu, and its maps when it is open. */
export function CategorySection({
	canEdit,
	children,
	menu,
	name,
	onToggle,
	open,
	rows,
	sorting,
}: {
	canEdit: boolean;
	/** Its maps. */
	children: ReactNode;
	menu: ReactNode;
	name: string;
	onToggle: () => void;
	open: boolean;
	rows: CategoryRows;
	/** Null: it is not one of the ordered categories. */
	sorting: CategoryPlace | null;
}) {
	const panelId = useId();
	const { category, maps, shown } = rows;
	const drag = sorting?.drag;
	return (
		<li
			className={cn("relative rounded-lg", drag && "z-10 bg-muted shadow-lg")}
			data-row={sorting ? name : undefined}
			style={drag ? { transform: `translateY(${drag.dy}px)` } : undefined}
		>
			<div className="flex min-h-12 items-center gap-1 rounded-lg hover:bg-tint">
				{sorting ? (
					<RowPlace
						canDrag={sorting.canDrag}
						canEdit={canEdit}
						name={name}
						onGrab={sorting.onGrab}
						onPlace={sorting.onPlace}
						onStep={sorting.onStep}
						place={sorting.place}
					/>
				) : null}
				<button
					aria-controls={panelId}
					aria-expanded={open}
					className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
					onClick={onToggle}
					type="button"
				>
					<span className="min-w-0 flex-1">
						<span className="block break-words font-semibold text-sm">
							{name}
						</span>
						<span className="block text-muted-foreground text-xs tabular-nums">
							{categoryLine(rows)}
							{shown.length === maps.length ? "" : `, ${shown.length} shown`}
						</span>
					</span>
					{category?.off ? <StatusPill>Off</StatusPill> : null}
					<ChevronDownIcon
						aria-hidden
						className={cn(
							"size-4 shrink-0 text-muted-foreground transition-transform",
							open && "rotate-180"
						)}
					/>
				</button>
				{canEdit ? menu : null}
			</div>
			<div hidden={!open} id={panelId}>
				{open && category?.note ? (
					<p className="whitespace-pre-line break-words px-3 pb-2 text-muted-foreground text-sm">
						{category.note}
					</p>
				) : null}
				{open ? children : null}
			</div>
		</li>
	);
}

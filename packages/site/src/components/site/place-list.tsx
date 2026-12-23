"use client";

// The list of the Customise mode (#849), drawn by titan.tf's sidebar and phone
// sheet and by the launcher's sidebar: every item of the sidebar and of the
// account menu in the player's order, hidden ones dimmed in place. An item
// goes anywhere: up, down, into the other menu, right to go under the main item
// above it, left to become a main item. A main item takes its subitems along.
import type { ArrangedSection } from "@hype/contracts/nav-layout-merge";
import { cn } from "@hype/ui/lib/utils";
import { type ReactNode, useEffect, useRef, useState } from "react";

import type { PlaceMoves } from "./place-menu";
import { type PlaceItem, PlaceRow } from "./place-row";
import {
	type Fits,
	type PlaceHeading,
	type PlaceSlot,
	placeRows,
	slotIn,
	slotNow,
	slotOut,
	slotsFor,
	slotUnder,
} from "./place-slots";
import { usePlaceDrag } from "./use-place-drag";

export interface PlaceListProps {
	fits: Fits;
	/** The menus, top to bottom. */
	headings: readonly PlaceHeading[];
	/** The open page's item: it moves, but always shows. */
	here?: string | null;
	itemOf: (id: string) => PlaceItem | undefined;
	/** Items that always show. */
	locked: ReadonlySet<string>;
	onHide: (id: string, hidden: boolean) => void;
	onMove: (id: string, to: { after: string | null; place: string }) => void;
	places: Readonly<Record<string, ArrangedSection>>;
	/** Thumb-high rows, on a phone. */
	roomy?: boolean;
}

/**
 * A row is dragged, moved with the arrow keys on its grip (up and down through
 * every spot, right under the main item above it, left to make it a main item),
 * or with its menu. Every change goes straight to `onMove` and `onHide`.
 */
export function PlaceList({
	fits,
	headings,
	here = null,
	itemOf,
	locked,
	onHide,
	onMove,
	places,
	roomy = false,
}: PlaceListProps) {
	const list = useRef<HTMLDivElement>(null);
	const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
	/** Read out after a change: the list moves in silence otherwise. */
	const [said, setSaid] = useState("");
	const itemsIn = (place: string) => places[place]?.all ?? [];
	const rows = placeRows(headings, itemsIn, (id) => itemOf(id)?.group, open);
	const titleOf = (id: string) => itemOf(id)?.title ?? "";

	// A row that changes menus is a new element, so its grip has to take the
	// focus again.
	const refocus = useRef<string | null>(null);
	useEffect(() => {
		const id = refocus.current;
		if (id === null) {
			return;
		}
		refocus.current = null;
		const grip = [
			...(list.current?.querySelectorAll<HTMLElement>("[data-row]") ?? []),
		]
			.find((row) => row.dataset.row === id)
			?.querySelector<HTMLElement>("[data-grip]");
		if (grip && grip !== document.activeElement) {
			grip.focus();
		}
	});

	const expand = (id: string, on: boolean) => {
		const next = new Set(open);
		if (on) {
			next.add(id);
		} else {
			next.delete(id);
		}
		setOpen(next);
	};
	const nameOf = (place: string) =>
		headings.find((heading) => heading.id === place)?.title ??
		titleOf(
			rows.find((row) => row.kind === "item" && row.group === place)?.id ?? ""
		);

	const land = (id: string, slot: PlaceSlot) => {
		const from = rows.find((row) => row.kind === "item" && row.id === id);
		const rest = itemsIn(slot.place).filter((other) => other !== id);
		const at = slot.after === null ? 0 : rest.indexOf(slot.after) + 1;
		refocus.current = id;
		if (slot.into) {
			// Open it, so the page is seen where it went.
			expand(slot.into, true);
		}
		onMove(id, { after: slot.after, place: slot.place });
		const where =
			from?.place === slot.place ? "" : `, in ${nameOf(slot.place)}`;
		setSaid(`${titleOf(id)}, ${at + 1} of ${rest.length + 1}${where}`);
	};
	const { drag, start } = usePlaceDrag(list, rows, fits, land);
	const landOn = (id: string, slot: PlaceSlot | null | undefined) => {
		if (slot) {
			land(id, slot);
		}
	};

	const step = (id: string, by: -1 | 1) => {
		const slots = slotsFor(rows, id, fits);
		landOn(id, slots[slotNow(rows, id, slots) + by]);
	};

	/** What the menu of a row offers. */
	const movesOf = (id: string): PlaceMoves => {
		const own = rows.find((row) => row.kind === "item" && row.id === id);
		const main = rows.find((row) => row.group === own?.place) ?? own;
		return {
			menus: headings
				.filter(({ id: place }) => place !== main?.place && fits(id, place))
				.map(({ id: place, title }) => ({
					slot: {
						after: itemsIn(place).at(-1) ?? null,
						level: 0,
						place,
						under: "",
					},
					title,
				})),
			out: slotOut(rows, id, fits),
			under: rows.flatMap((row) => {
				const item = row.level === 0 ? itemOf(row.id) : undefined;
				const slot = row.group === own?.place ? null : slotUnder(row, id, fits);
				return item && slot ? [{ id: row.id, item, slot }] : [];
			}),
		};
	};

	const rowsIn = (place: string, level: 0 | 1): ReactNode =>
		itemsIn(place).map((id) => {
			const item = itemOf(id);
			if (!item) {
				return null;
			}
			const hidden = places[place]?.hidden.includes(id) ?? false;
			const subitems = level === 0 && item.group ? itemsIn(item.group) : [];
			const expanded = subitems.length > 0 && open.has(id);
			return (
				<PlaceRow
					drag={drag?.id === id ? drag : null}
					expanded={expanded}
					here={here === id}
					hidden={hidden}
					id={id}
					into={drag?.landing?.slot.into === id}
					item={item}
					key={id}
					level={level}
					locked={locked.has(id)}
					moves={() => movesOf(id)}
					onExpand={subitems.length > 0 ? (on) => expand(id, on) : null}
					onGrab={start(id)}
					onHide={() => {
						onHide(id, !hidden);
						setSaid(`${item.title} ${hidden ? "shown" : "hidden"}`);
					}}
					onLand={(slot) => land(id, slot)}
					onLevel={(by) =>
						landOn(id, (by === 1 ? slotIn : slotOut)(rows, id, fits))
					}
					onStep={(by) => step(id, by)}
					roomy={roomy}
				>
					{item.group && expanded ? (
						<ul aria-label={item.title}>{rowsIn(item.group, 1)}</ul>
					) : null}
				</PlaceRow>
			);
		});

	const line = drag?.landing?.line ?? null;
	return (
		<>
			<div className="relative" ref={list}>
				{headings.map(({ id, title }, index) => (
					<section aria-label={title} key={id}>
						<p
							className={cn(
								"px-3 pb-1 font-semibold text-muted-foreground text-xs",
								index > 0 && "pt-4"
							)}
							data-heading={id}
						>
							{title}
						</p>
						<ul>{rowsIn(id, 0)}</ul>
					</section>
				))}
				{line === null ? null : (
					<div
						aria-hidden="true"
						className={cn(
							"pointer-events-none absolute right-2 z-20 h-0.5 -translate-y-1/2 rounded-full bg-brand",
							drag?.landing?.slot.level === 1 ? "left-9" : "left-2"
						)}
						data-level={drag?.landing?.slot.level}
						data-part="landing"
						style={{ top: line }}
					/>
				)}
			</div>
			<p className="sr-only" role="status">
				{said}
			</p>
		</>
	);
}

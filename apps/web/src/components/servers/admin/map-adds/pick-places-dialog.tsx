"use client";

import { MAP_ADD_PLACES_MAX } from "@hype/contracts/staff-map-adds";
import { Button } from "@hype/ui/components/button";
import { Checkbox } from "@hype/ui/components/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useId, useMemo, useState } from "react";

import { SearchField } from "@/components/admin/kit/controls";
import { countLabel } from "@/lib/format";

/** Rows drawn at once; a search finds the rest. */
const SHOWN = 80;

interface PlaceRow {
	/** The small line under the name. */
	detail: string;
	id: string;
	name: string;
}

export interface PlaceKind {
	hint: string;
	/** "map pool", for the counts. */
	noun: string;
	rows: readonly PlaceRow[];
	title: string;
}

function PickForm({
	kind,
	onClose,
	onPick,
	picked,
}: {
	kind: PlaceKind;
	onClose: () => void;
	onPick: (ids: string[]) => void;
	picked: readonly string[];
}) {
	const id = useId();
	const [search, setSearch] = useState("");
	const [ticked, setTicked] = useState<ReadonlySet<string>>(
		() => new Set(picked)
	);
	const found = useMemo(() => {
		const query = search.trim().toLowerCase();
		return kind.rows.filter(({ detail, name }) =>
			`${name} ${detail}`.toLowerCase().includes(query)
		);
	}, [kind.rows, search]);
	const tick = (row: string, on: boolean) => {
		const next = new Set(ticked);
		if (on) {
			next.add(row);
		} else {
			next.delete(row);
		}
		setTicked(next);
	};
	const tooMany = ticked.size > MAP_ADD_PLACES_MAX;
	return (
		<form
			className="min-w-0 space-y-4"
			noValidate
			onSubmit={(event) => {
				event.preventDefault();
				event.stopPropagation();
				onPick([...ticked]);
				onClose();
			}}
		>
			<DialogHeader>
				<DialogTitle>{kind.title}</DialogTitle>
				<DialogDescription>{kind.hint}</DialogDescription>
			</DialogHeader>
			<div className="space-y-2">
				<SearchField
					label={`Search ${kind.title.toLowerCase()}`}
					onChange={setSearch}
					placeholder="Search"
					value={search}
				/>
				<ul
					aria-label={kind.title}
					className="max-h-[min(16rem,28dvh)] overflow-y-auto overscroll-contain rounded-lg bg-tint p-1"
				>
					{found.slice(0, SHOWN).map((row) => (
						<li key={row.id}>
							<label
								className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 py-1.5 hover:bg-tint-strong"
								htmlFor={`${id}-${row.id}`}
							>
								<Checkbox
									checked={ticked.has(row.id)}
									id={`${id}-${row.id}`}
									onCheckedChange={(on) => tick(row.id, on)}
								/>
								<span className="min-w-0 flex-1 text-sm">
									<span className="block break-words">{row.name}</span>
									{row.detail ? (
										<span className="block break-words text-muted-foreground text-xs tabular-nums">
											{row.detail}
										</span>
									) : null}
								</span>
							</label>
						</li>
					))}
					{found.length > SHOWN ? (
						<li className="px-3 py-2 text-muted-foreground text-sm">
							{countLabel(found.length - SHOWN, `more ${kind.noun}`)}. Search to
							find them.
						</li>
					) : null}
					{found.length === 0 ? (
						<li className="px-3 py-4 text-center text-muted-foreground text-sm">
							No {kind.noun} matches.
						</li>
					) : null}
				</ul>
				<p className="text-muted-foreground text-sm tabular-nums" role="status">
					{tooMany
						? `Tick ${MAP_ADD_PLACES_MAX} at most.`
						: `${countLabel(ticked.size, kind.noun)} ticked`}
				</p>
			</div>
			<DialogFooter>
				<Button
					className="h-11 sm:h-8"
					onClick={onClose}
					type="button"
					variant="outline"
				>
					Cancel
				</Button>
				<Button className="h-11 sm:h-8" disabled={tooMany} type="submit">
					Use these
				</Button>
			</DialogFooter>
		</form>
	);
}

/** Tick map pools, server templates or servers; a bottom drawer on phones. */
export function PickPlacesDialog({
	onOpenChange,
	open,
	...form
}: {
	kind: PlaceKind;
	onOpenChange: (open: boolean) => void;
	onPick: (ids: string[]) => void;
	open: boolean;
	picked: readonly string[];
}) {
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-lg">
				<PickForm {...form} onClose={() => onOpenChange(false)} />
			</DialogContent>
		</Dialog>
	);
}

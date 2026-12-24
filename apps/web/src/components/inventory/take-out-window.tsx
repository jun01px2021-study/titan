"use client";

// Take many items out of the collection book at once (#1821): the player
// picks them, and the server gives the copies back as a bulk job (#1721), so
// the page can be left.
import type {
	BulkJobStart,
	TakeOutJobRequest,
} from "@hype/contracts/bulk-jobs";
import { AUTO_SLOT_MAX } from "@hype/contracts/collection-auto-slot";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useMutation } from "@tanstack/react-query";
import { BookUpIcon } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";

import { useBulkStart } from "@/components/bulk-jobs/use-bulk-jobs";
import { ItemGrid, ItemTile } from "@/components/items/item-tile";
import { ListSearchBox, NoMatch } from "@/components/items/picker/list-bar";
import { formatNumber } from "@/lib/format";

import { itemsText } from "./auto-slot-model";
import { ChosenMark } from "./auto-slot-preview";
import { toastError } from "./hooks";
import { type KeptGroup, type KeptItem, keptGroups } from "./take-out-model";
import type { CollectionSection } from "./types";

function KeptTile({
	disabled,
	item,
	on,
	onToggle,
}: {
	disabled: boolean;
	item: KeptItem;
	on: boolean;
	onToggle: (slotIds: string[], on: boolean) => void;
}) {
	const level = item.copy?.level;
	const line = typeof level === "number" ? `Level ${level}` : "No level";
	return (
		<div className="w-20">
			<ItemTile
				badge={on ? <ChosenMark /> : null}
				disabled={disabled}
				item={{ ...item, ...item.copy }}
				note={`${line}, ${on ? "will be taken out" : "stays in the book"}`}
				onClick={() => onToggle([item.slotId], !on)}
				selected={on}
			/>
			{/* The tile's own label says the same to a screen reader. */}
			<p
				aria-hidden="true"
				className="mt-1 text-center text-muted-foreground text-xs tabular-nums leading-tight"
			>
				{line}
			</p>
		</div>
	);
}

function Group({
	chosen,
	disabled,
	group: { items, title },
	onToggle,
}: {
	chosen: ReadonlySet<string>;
	disabled: boolean;
	group: KeptGroup;
	onToggle: (slotIds: string[], on: boolean) => void;
}) {
	const on = items.filter(({ slotId }) => chosen.has(slotId)).length;
	const all = on === items.length;
	return (
		<section aria-label={title} className="space-y-2">
			<div className="flex items-center justify-between gap-3 text-sm">
				<h3 className="font-medium">{title}</h3>
				<Button
					aria-label={`${all ? "Clear" : "Choose all of"} ${title}`}
					disabled={disabled}
					onClick={() =>
						onToggle(
							items.map(({ slotId }) => slotId),
							!all
						)
					}
					size="sm"
					variant="ghost"
				>
					{all ? "Clear" : "Choose all"}
					<span className="text-muted-foreground tabular-nums">
						{formatNumber(on)} of {formatNumber(items.length)}
					</span>
				</Button>
			</div>
			<ItemGrid>
				{items.map((item) => (
					<KeptTile
						disabled={disabled}
						item={item}
						key={item.slotId}
						on={chosen.has(item.slotId)}
						onToggle={onToggle}
					/>
				))}
			</ItemGrid>
		</section>
	);
}

function Picker({
	onClose,
	sections,
}: {
	onClose: () => void;
	sections: readonly CollectionSection[];
}) {
	const [search, setSearch] = useState("");
	const typed = useDeferredValue(search);
	const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
	const groups = useMemo(() => keptGroups(sections, typed), [sections, typed]);
	const everything = useMemo(
		() =>
			keptGroups(sections, "").flatMap(({ items }) =>
				items.map(({ slotId }) => slotId)
			),
		[sections]
	);
	// One that left the book meanwhile no longer counts.
	const ids = everything.filter((id) => picked.has(id)).slice(0, AUTO_SLOT_MAX);
	const chosen = new Set(ids);
	const start = useBulkStart<TakeOutJobRequest>(
		"/api/inventory/collection/take-out/jobs"
	);
	const takeOut = useMutation({
		mutationFn: (): Promise<BulkJobStart> => start({ ids }),
		onError: toastError,
		onSuccess: ({ started }) => {
			// Another one still runs: the player keeps what they picked.
			if (started) {
				onClose();
			}
		},
	});
	const toggle = (slotIds: string[], on: boolean) =>
		setPicked((before) => {
			const next = new Set(before);
			for (const id of slotIds) {
				if (on) {
					next.add(id);
				} else {
					next.delete(id);
				}
			}
			return next;
		});
	const all = ids.length > 0 && ids.length === everything.length;
	return (
		<>
			<DialogHeader>
				<DialogTitle>Take items out</DialogTitle>
				<DialogDescription>
					Pick what goes back to your backpack. Each copy comes back as it was,
					and you keep the XP. Slotting it again pays no XP.
				</DialogDescription>
			</DialogHeader>
			<div className="flex items-center gap-2">
				<div className="min-w-0 flex-1">
					<ListSearchBox
						label="Search items in your book"
						onChange={setSearch}
						placeholder="Search name or rarity"
						value={search}
					/>
				</div>
				<Button
					disabled={takeOut.isPending}
					onClick={() => toggle(everything, !all)}
					variant="outline"
				>
					{all ? "Clear all" : "Choose everything"}
				</Button>
			</div>
			<div className="space-y-4 p-1 sm:max-h-[45vh] sm:overflow-y-auto">
				{groups.map((group) => (
					<Group
						chosen={chosen}
						disabled={takeOut.isPending}
						group={group}
						key={group.key}
						onToggle={toggle}
					/>
				))}
				{groups.length === 0 ? <NoMatch onClear={() => setSearch("")} /> : null}
			</div>
			<DialogFooter>
				<Button
					busy={takeOut.isPending}
					disabled={ids.length === 0}
					onClick={() => takeOut.mutate()}
				>
					<BookUpIcon />
					{ids.length > 0 ? `Take out ${itemsText(ids.length)}` : "Take out"}
				</Button>
			</DialogFooter>
		</>
	);
}

/** A drawer from the bottom on a phone, like every dialog. */
export function TakeOutWindow({
	onClose,
	open,
	sections,
}: {
	onClose: () => void;
	open: boolean;
	/** The sections of the player's own book. */
	sections: readonly CollectionSection[];
}) {
	return (
		<Dialog onOpenChange={(next) => (next ? null : onClose())} open={open}>
			<DialogContent className="sm:max-w-2xl">
				<Picker onClose={onClose} sections={sections} />
			</DialogContent>
		</Dialog>
	);
}

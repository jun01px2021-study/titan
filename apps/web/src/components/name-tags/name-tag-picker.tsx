"use client";

import type { InventoryRow } from "@hype/contracts/inventory";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Skeleton } from "@hype/ui/components/skeleton";
import { cn } from "@hype/ui/lib/utils";
import { CircleSlashIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { useItemView } from "@/components/commerce/use-item-view";
import { ChoiceTile } from "@/components/flair/look-tiles";
import { presetTitle } from "@/components/inventory/equip-words";
import { itemSearch } from "@/components/items/picker/model";
import { PickerSearch } from "@/components/items/picker/picker-search";
import {
	equipTag,
	isBackMade,
	isTagItem,
	otherSlot,
	sameTag,
	sameValue,
	tagFromItem,
	tagsOfSlots,
} from "@/components/name-tags/name-fit";
import {
	type ChatPrefix,
	type NameDyes,
	type NameSelf,
	type NameSlot,
	type NameSlots,
	type SlotValue,
	slotLabel,
	type TagItem,
} from "@/components/name-tags/types";
import { TagPicture } from "./name-card";
import { NamePreview } from "./name-preview";
import { NameTagShelf } from "./name-tag-shelf";

const WORN_NOTE: Record<NameSlot, string> = {
	back: "Worn after",
	front: "Worn before",
};
const WHERE: Record<NameSlot, string> = {
	back: "after your name",
	front: "before your name",
};

/** The copy as sent, so its picture and card show its own paint. */
const toTag = (row: InventoryRow): TagItem => ({ ...row, inventoryId: row.id });

/** Tags made for this side first (a starred tag was made for after the name). */
function sortFor(slot: NameSlot, rows: InventoryRow[]): InventoryRow[] {
	const fits = (row: InventoryRow) =>
		isBackMade(row.name) === (slot === "back");
	return [...rows.filter(fits), ...rows.filter((row) => !fits(row))];
}

export interface PickerProps {
	dyes?: NameDyes;
	hasBackSlot?: boolean;
	/** Shown in place of the tags when they could not be loaded. */
	loadError?: ReactNode;
	onClose: () => void;
	onSave: (next: NameSlots) => void;
	/** The player's name tags; undefined while they load. */
	owned: InventoryRow[] | undefined;
	prefix?: ChatPrefix | null;
	/** The name of the preset the tags are for. */
	preset: string;
	self: NameSelf;
	/** What is saved now. */
	slots: NameSlots;
}

function PickerBody({
	slot,
	dyes,
	hasBackSlot = true,
	loadError,
	onClose,
	onOpenItem,
	onSave,
	owned,
	prefix,
	self,
	slots,
}: PickerProps & {
	/** Opens a shop item in this window. */
	onOpenItem: (itemId: string) => void;
	slot: NameSlot;
}) {
	// Not picked yet: what is saved, also when a tag bought here was put on.
	const [picked, setPicked] = useState<SlotValue>();
	const choice = picked === undefined ? slots[slot] : picked;
	const [search, setSearch] = useState("");
	const [trying, setTrying] = useState<SlotValue>();
	const other = otherSlot(slot);
	const next = equipTag(slots, slot, choice);
	const shown = equipTag(slots, slot, trying === undefined ? choice : trying);
	const dirty = !sameValue(choice, slots[slot]);
	const option = (value: SlotValue) => ({
		onClick: () => setPicked(value),
		onTry: (on: boolean) => setTrying(on ? value : undefined),
		selected: sameValue(choice, value),
	});
	const moving = next.moved && isTagItem(choice);
	const found = owned && sortFor(slot, owned.filter(itemSearch(search)));
	return (
		<>
			<NamePreview
				compact
				dyes={dyes}
				prefix={prefix}
				self={self}
				tags={tagsOfSlots(shown.slots, hasBackSlot)}
			/>
			{owned?.length ? (
				<PickerSearch
					label="Search name tags"
					onChange={setSearch}
					placeholder="Search your name tags"
					value={search}
				/>
			) : null}
			{/* On a phone the drawer scrolls, not the list: beside the preview and
			    the footer a list of its own shrank to nothing (#1744). */}
			<div className="flex shrink-0 flex-wrap gap-2 p-1 md:max-h-[36vh] md:overflow-y-auto">
				<ChoiceTile name="Empty slot" {...option(null)}>
					<CircleSlashIcon className="size-6 text-muted-foreground" />
				</ChoiceTile>
				<ChoiceTile name="Random" note="A favourite tag" {...option("random")}>
					<TagPicture value="random" />
				</ChoiceTile>
				{found
					? found.map((row) => {
							const tag = toTag(row);
							let note: string | undefined;
							if (sameTag(slots[other], tag)) {
								note = WORN_NOTE[other];
							} else if (isBackMade(row.name)) {
								note = "Made for after";
							} else if (row.level) {
								note = `Level ${row.level}`;
							}
							return (
								<ChoiceTile
									key={row.id}
									name={tagFromItem(row).text}
									note={note}
									quality={row.quality}
									{...option(tag)}
								>
									<TagPicture value={tag} />
								</ChoiceTile>
							);
						})
					: null}
				{owned || loadError
					? null
					: Array.from({ length: 6 }, (_, i) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: static skeleton
							<Skeleton className="size-20" key={i} />
						))}
			</div>
			{loadError}
			{search.trim() && found?.length === 0 ? (
				<p className="text-muted-foreground text-sm">
					None of your name tags matches.
				</p>
			) : null}
			{owned?.length === 0 ? (
				<NameTagShelf
					note="Press one to see it and buy it here, or look for one from another player on the Market."
					onOpen={onOpenItem}
					title="You do not own a name tag yet."
				/>
			) : (
				<p className="text-muted-foreground text-xs">
					{moving && isTagItem(choice)
						? `"${tagFromItem(choice).text}" moves here from the slot ${WHERE[other]}. That slot will be empty: one tag cannot be worn twice.`
						: "Pick a tag to see it on your name. Nothing changes until you save."}
				</p>
			)}
			<DialogFooter>
				<Button onClick={onClose} variant="outline">
					Cancel
				</Button>
				<Button disabled={!dirty} onClick={() => onSave(next.slots)}>
					Save
				</Button>
			</DialogFooter>
		</>
	);
}

/**
 * "Select item to equip" for one of the two name tag slots: the live name
 * preview on top, the player's tags under it. Pointing at a tag tries it on,
 * picking selects it, Save closes the window and writes it. Draws only what it is given.
 */
export function NameTagPicker({
	slot,
	...props
}: PickerProps & { slot: NameSlot | null }) {
	const shopItem = useItemView();
	const close = () => {
		shopItem.close();
		props.onClose();
	};
	return (
		<Dialog
			onOpenChange={(open) => (open ? null : close())}
			open={slot !== null}
		>
			<DialogContent className={cn("sm:max-w-2xl", shopItem.contentClass)}>
				{shopItem.opened ? null : (
					<DialogHeader>
						<DialogTitle>Select item to equip</DialogTitle>
						<DialogDescription>
							{slot
								? `${slotLabel(slot, props.hasBackSlot)} · ${presetTitle(props.preset)}`
								: null}
						</DialogDescription>
					</DialogHeader>
				)}
				{slot ? (
					<PickerBody
						key={slot}
						slot={slot}
						{...props}
						onClose={close}
						onOpenItem={shopItem.open}
					/>
				) : null}
				{shopItem.view}
			</DialogContent>
		</Dialog>
	);
}

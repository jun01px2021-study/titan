"use client";

import { plainText } from "@hype/contracts/colour-codes";
import {
	type FlairItem,
	type FlairKind,
	type FlairLoadout,
	flairPriceCents,
	formatFlairCredits,
} from "@hype/contracts/flair-catalog";
import {
	formatPlay,
	HOURS,
	priceCents,
	WARDROBE,
	type WardrobeItem,
} from "@hype/contracts/wardrobe-catalog";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { CircleSlashIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { type ReactNode, useState } from "react";

import {
	SITE_SHELF_HREF,
	siteShopHref,
} from "@/components/commerce/shop-filters";
import { siteShopRef } from "@/components/commerce/site-shop";
import { tryOn } from "@/components/flair/flair-model";
import {
	FlairPicture,
	FlairPreview,
	type FlairSelf,
	listedFlairOfKind,
	lockedLabel,
	lockedReason,
	type SeasonProgressMap,
} from "./flair-preview";
import { type LookSlot, slotLabel } from "./look-slots";
import { ChoiceTile } from "./look-tiles";

/**
 * What a press on a locked (or not wearable) tile says: how to get the item
 * and, for one sold for credits, a link to its Shop entry. An earned item has
 * no link: its text says how to earn it.
 */
export interface LockedNote {
	href?: string;
	label?: string;
	text: string;
}

const SHOP_LINK = "View in the Shop";

/** The note of a locked Flair tile (lockedReason, and its Shop entry). */
export const flairLockedNote = (
	item: FlairItem,
	progress: Parameters<typeof lockedReason>[1]
): LockedNote => ({
	text: lockedReason(item, progress),
	...(flairPriceCents(item) === null
		? {}
		: { href: siteShopHref(siteShopRef("flair", item.id)), label: SHOP_LINK }),
});

/** The note of a Wardrobe tile: its Shop entry, or where an owned one is. */
export const wardrobeNote = (item: WardrobeItem, owned: boolean): LockedNote =>
	owned
		? {
				href: "/loadout?tab=cosmetics",
				label: "Open Cosmetics",
				text: `You own ${plainText(item.name)}. It is kept with your Cosmetics in the Loadout.`,
			}
		: {
				href: siteShopHref(siteShopRef("wardrobe", item.id)),
				label: SHOP_LINK,
				text: `${plainText(item.name)} is sold in the Shop for ${formatFlairCredits(priceCents(item))}.`,
			};

/** The Wardrobe picker's note before a tile is pressed. */
const WARDROBE_HINT: LockedNote = {
	href: SITE_SHELF_HREF,
	label: "Browse Site Look items",
	text: "Wardrobe cosmetics are sold in the Shop for credits.",
};

/** The note under the tiles, pinned to the bottom of the phone drawer. */
function NoteBar({
	note,
	hint = "",
}: {
	note: LockedNote | null;
	hint?: string;
}) {
	return (
		<div
			className="flex flex-wrap items-center justify-between gap-2 max-sm:sticky max-sm:bottom-0 max-sm:z-10 max-sm:-mx-4 max-sm:bg-popover max-sm:px-4 max-sm:pt-2 max-sm:pb-4"
			data-drawer-footer=""
			role="status"
		>
			<p
				className={
					note ? "min-w-0 flex-1 text-sm" : "text-muted-foreground text-xs"
				}
			>
				{note === null ? hint : note.text}
			</p>
			{note?.href ? (
				<Button
					nativeButton={false}
					render={<Link href={note.href as Route} />}
					size="sm"
				>
					{note.label}
				</Button>
			) : null}
		</div>
	);
}

function WardrobePicture({ item }: { item: WardrobeItem }) {
	return (
		// biome-ignore lint/performance/noImgElement: tiny static stills from public/
		<img
			alt=""
			className="size-full rounded-md object-cover"
			height={68}
			src={item.image}
			width={68}
		/>
	);
}

/**
 * The tiles of one flair kind in the picker: the empty slot, then the items
 * the listing rule lists (listedFlairOfKind), owned first, each in catalogue
 * order. A locked tile says how to get it. `onTry` gets the id pointed at
 * (null for the empty slot), undefined when the pointer leaves.
 */
export function FlairChoices({
	kind,
	owned,
	equipped,
	pending,
	progress,
	owner,
	onPick,
	onLocked,
	onTry,
}: {
	kind: FlairKind;
	owned: ReadonlySet<string>;
	equipped: FlairLoadout;
	pending: boolean;
	progress: SeasonProgressMap;
	/** SteamID64 the pictures are drawn for. */
	owner: string;
	onPick: (itemId: string | null) => void;
	onLocked: (note: LockedNote) => void;
	onTry: (itemId: string | null | undefined) => void;
}) {
	const items = listedFlairOfKind(kind, owned, progress);
	const sorted = [
		...items.filter((i) => owned.has(i.id)),
		...items.filter((i) => !owned.has(i.id)),
	];
	return (
		<div className="flex max-h-[44vh] flex-wrap gap-2 overflow-y-auto pt-1">
			<ChoiceTile
				disabled={pending}
				name="Empty slot"
				onClick={() => onPick(null)}
				onTry={(on) => onTry(on ? null : undefined)}
				selected={equipped[kind] === undefined}
			>
				<CircleSlashIcon className="size-6 text-muted-foreground" />
			</ChoiceTile>
			{sorted.map((item) => {
				const mine = owned.has(item.id);
				const itemProgress = progress.get(item.id);
				return (
					<ChoiceTile
						disabled={pending}
						key={item.id}
						locked={!mine}
						lockText={mine ? undefined : lockedLabel(item, itemProgress)}
						name={plainText(item.name)}
						onClick={() =>
							mine
								? onPick(item.id)
								: onLocked(flairLockedNote(item, itemProgress))
						}
						onTry={(on) => onTry(on ? item.id : undefined)}
						quality={item.quality}
						selected={equipped[kind] === item.id}
					>
						<FlairPicture item={item} kind={kind} owner={owner} />
					</ChoiceTile>
				);
			})}
		</div>
	);
}

/**
 * The "Select item to wear" dialog of one slot. A chunk of its own:
 * profile-look.tsx loads it when a slot is first pressed.
 */
export function LookPicker({
	slot,
	self,
	owned,
	equipped,
	pending,
	progress,
	onClose,
	onEquip,
	wardrobeOwned,
}: {
	slot: LookSlot | null;
	self: FlairSelf;
	owned: ReadonlySet<string>;
	equipped: FlairLoadout;
	pending: boolean;
	progress: SeasonProgressMap;
	onClose: () => void;
	onEquip: (kind: FlairKind, itemId: string | null) => void;
	/** The Wardrobe items the player owns (GET /api/wardrobe). */
	wardrobeOwned: ReadonlySet<string>;
}) {
	const [trying, setTrying] = useState<{
		kind: FlairKind;
		id: string | null;
	}>();
	const [note, setNote] = useState<LockedNote | null>(null);
	const close = () => {
		setTrying(undefined);
		setNote(null);
		onClose();
	};
	let body: ReactNode = null;
	if (slot?.source === "flair") {
		const { kind } = slot;
		body = (
			<>
				<FlairPreview loadout={tryOn(equipped, trying)} self={self} />
				<FlairChoices
					equipped={equipped}
					kind={kind}
					onLocked={setNote}
					onPick={(id) => {
						onEquip(kind, id);
						close();
					}}
					onTry={(id) => setTrying(id === undefined ? undefined : { id, kind })}
					owned={owned}
					owner={self.steamId}
					pending={pending}
					progress={progress}
				/>
				<NoteBar
					hint="Point at an item to try it on. Locked items say how to get them."
					note={note}
				/>
			</>
		);
	} else if (slot?.source === "wardrobe") {
		const items = WARDROBE.filter((i) => i.kind === slot.kind);
		body = (
			<>
				<div className="flex max-h-[50vh] flex-wrap gap-2 overflow-y-auto">
					<ChoiceTile name="Empty slot" onClick={close} selected>
						<CircleSlashIcon className="size-6 text-muted-foreground" />
					</ChoiceTile>
					{items.map((item) => {
						const mine = wardrobeOwned.has(item.id);
						return (
							<ChoiceTile
								key={item.id}
								locked={!mine}
								lockText={mine ? undefined : formatPlay(HOURS[item.kind])}
								name={plainText(item.name)}
								note={mine ? "Owned" : undefined}
								onClick={() => setNote(wardrobeNote(item, mine))}
							>
								<WardrobePicture item={item} />
							</ChoiceTile>
						);
					})}
				</div>
				<NoteBar note={note ?? WARDROBE_HINT} />
			</>
		);
	}
	return (
		<Dialog
			onOpenChange={(open) => (open ? null : close())}
			open={Boolean(slot)}
		>
			<DialogContent className="sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>Select item to wear</DialogTitle>
					<DialogDescription>
						{slot ? `${slotLabel(slot)} · Profile look` : null}
					</DialogDescription>
				</DialogHeader>
				{body}
			</DialogContent>
		</Dialog>
	);
}

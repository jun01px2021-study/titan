"use client";

import { plainText } from "@hype/contracts/colour-codes";
import {
	type FlairItem,
	type FlairKind,
	type FlairLoadout,
	findFlairItem,
	flairPriceCents,
	formatFlairCredits,
	shownFlair,
	themeHides,
} from "@hype/contracts/flair-catalog";
import { isOwnPieceId } from "@hype/contracts/flair-piece-id";
import { siteItemOfLegacyId } from "@hype/contracts/site-items";
import {
	formatPlay,
	HOURS,
	priceCents,
	WARDROBE,
	type WardrobeItem,
	type WardrobeKind,
	type WardrobeLoadout,
} from "@hype/contracts/wardrobe-catalog";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { cn } from "@hype/ui/lib/utils";
import { CircleSlashIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { type ReactNode, useRef, useState } from "react";

import {
	lookItemId,
	SITE_SHELF_HREF,
} from "@/components/commerce/shop-filters";
import { siteShopRef } from "@/components/commerce/site-shop";
import { useItemView } from "@/components/commerce/use-item-view";
import { withCurrency } from "@/components/core/currency-amount";
import { tryOn } from "@/components/flair/flair-model";
import { SiteThemePreview } from "@/components/site-themes/site-theme-preview";
import { DesignLink } from "./design-link";
import {
	FlairPicture,
	FlairPreview,
	type FlairSelf,
	listedFlairOfKind,
	lockedLabel,
	lockedReason,
} from "./flair-preview";
import { type LookSlot, slotLabel } from "./look-slots";
import { ChoiceTile } from "./look-tiles";
import { WardrobePicture } from "./wardrobe-picture";

/**
 * What a press on a locked tile says: how to get the item
 * and, for one sold for credits, its shop item, which opens and is bought in
 * this same window. An earned item has neither: its text says how to earn it.
 */
export interface LockedNote {
	href?: string;
	/** The shop item its button opens. */
	itemId?: string;
	label?: string;
	text: string;
}

/** The button of an item sold for credits, or nothing. */
const saleOf = (ref: string): Pick<LockedNote, "itemId" | "label"> => {
	const itemId = lookItemId(ref);
	return itemId === null ? {} : { itemId, label: "See and buy" };
};

/** The note of a locked Flair tile (lockedReason, and its shop item). */
export const flairLockedNote = (item: FlairItem): LockedNote => ({
	text: lockedReason(item),
	...(flairPriceCents(item) === null
		? {}
		: saleOf(siteShopRef("flair", item.id))),
});

/** The note of a locked Wardrobe tile: its shop item. */
export const wardrobeNote = (item: WardrobeItem): LockedNote => ({
	...saleOf(siteShopRef("wardrobe", item.id)),
	text: `${plainText(item.name)} is sold in the Shop for ${formatFlairCredits(priceCents(item))}.`,
});

/** The Wardrobe picker's note before a tile is pressed. */
const WARDROBE_HINT: LockedNote = {
	href: SITE_SHELF_HREF,
	label: "Browse Site Look items",
	text: "Wardrobe cosmetics are sold in the Shop for credits.",
};

/** What an item of a slot does once worn, for a player who owns one. */
const wardrobeHint = (kind: WardrobeKind): LockedNote => ({
	text:
		kind === "unusual"
			? "It burns over your figure on your profile and the podiums."
			: "Your figure on your profile and the podiums does it. A stance, a taunt and an animated avatar take turns: a new one replaces the last.",
});

/** The note, until the player owns the item it sells. */
function openNote(
	note: LockedNote | null,
	owned: ReadonlySet<string>
): LockedNote | null {
	const sold = note?.itemId ? siteItemOfLegacyId(Number(note.itemId)) : null;
	return sold && owned.has(sold.id) ? null : note;
}

/** The note under the tiles, pinned to the bottom of the phone drawer. */
function NoteBar({
	note,
	hint = "",
	mouseHint,
	onBuy,
}: {
	note: LockedNote | null;
	hint?: string;
	/** Goes before the hint where the preview shows: not on a phone. */
	mouseHint?: string;
	/** Opens the shop item of a note that sells one. */
	onBuy: (itemId: string) => void;
}) {
	const itemId = note?.itemId;
	return (
		<div
			className="flex flex-wrap items-center justify-between gap-2 max-md:sticky max-md:bottom-0 max-md:z-10 max-md:-mx-4 max-md:bg-popover max-md:px-4 max-md:pt-2 max-md:pb-4"
			data-drawer-footer=""
			role="status"
		>
			<p
				className={
					note ? "min-w-0 flex-1 text-sm" : "text-muted-foreground text-xs"
				}
			>
				{note === null && mouseHint ? (
					<span className="max-md:hidden">{mouseHint} </span>
				) : null}
				{withCurrency(note === null ? hint : note.text)}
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
			{note && itemId ? (
				<Button onClick={() => onBuy(itemId)} size="sm">
					{note.label}
				</Button>
			) : null}
		</div>
	);
}

/**
 * The preview card is taller in a theme than without one. The window keeps the
 * taller height, so its tiles and buttons stay under the pointer while themes
 * are tried on. The preview answers a mouse over a tile; a phone has none, and
 * its half-screen drawer has no room for it, so there the tiles get the room.
 */
const PREVIEW_PLACE = "contents max-md:hidden";
const THEME_PLACE = "max-md:hidden md:grid md:min-h-[310px] md:content-center";

/** What a slot shows above its tiles: a page of the site, or the profile. */
function SlotPreview({
	kind,
	equipped,
	trying,
	note,
	self,
}: {
	kind: FlairKind;
	equipped: FlairLoadout;
	trying: { kind: FlairKind; id: string | null } | undefined;
	note: LockedNote | null;
	self: FlairSelf;
}) {
	const shown = tryOn(equipped, trying);
	if (kind !== "siteTheme") {
		return (
			<div className={kind === "theme" ? THEME_PLACE : PREVIEW_PLACE}>
				<FlairPreview loadout={shown} self={self} />
			</div>
		);
	}
	// On a phone nothing is pointed at: the locked theme pressed last is it.
	const asked =
		!trying && note?.itemId
			? siteItemOfLegacyId(Number(note.itemId))?.id
			: undefined;
	return <SiteThemePreview itemId={asked ?? shown.siteTheme} />;
}

/** The line under the title: the slot, and where it shows. */
function slotLine(slot: LookSlot): string {
	return `${slotLabel(slot)} · ${slot.kind === "siteTheme" ? "Website" : "Profile look"}`;
}

/** The line under the tiles of a slot, and its first words with a mouse. */
function hintsOf(
	kind: FlairKind,
	covered: boolean
): { hint: string; mouseHint?: string } {
	if (kind === "siteTheme") {
		return { hint: "Only you see it. Locked items say how to get them." };
	}
	return covered
		? {
				hint: "Your profile theme brings its own. Pick an item to wear it on top.",
			}
		: {
				hint: "Locked items say how to get them.",
				mouseHint: "Point at an item to try it on.",
			};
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
	owner,
	onKeep,
	onPick,
	onLocked,
	onTry,
}: {
	kind: FlairKind;
	owned: ReadonlySet<string>;
	equipped: FlairLoadout;
	pending: boolean;
	/** SteamID64 the pictures are drawn for. */
	owner: string;
	/** The player's own design, which is worn already, was pressed (#1630). */
	onKeep?: () => void;
	onPick: (itemId: string | null) => void;
	onLocked: (note: LockedNote) => void;
	onTry: (itemId: string | null | undefined) => void;
}) {
	const items = listedFlairOfKind(kind, owned);
	const worn = shownFlair(equipped)[kind];
	const ownDesign =
		worn && isOwnPieceId(worn) ? findFlairItem(worn) : undefined;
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
				selected={worn === undefined}
			>
				<CircleSlashIcon className="size-6 text-muted-foreground" />
			</ChoiceTile>
			{ownDesign ? (
				<ChoiceTile
					disabled={pending}
					name="Your design"
					onClick={() => onKeep?.()}
					onTry={(on) => onTry(on ? ownDesign.id : undefined)}
					selected
				>
					<FlairPicture item={ownDesign} kind={kind} owner={owner} />
				</ChoiceTile>
			) : null}
			{sorted.map((item) => {
				const mine = owned.has(item.id);
				return (
					<ChoiceTile
						disabled={pending}
						key={item.id}
						locked={!mine}
						lockText={mine ? undefined : lockedLabel(item)}
						name={plainText(item.name)}
						onClick={() =>
							mine ? onPick(item.id) : onLocked(flairLockedNote(item))
						}
						onTry={(on) => onTry(on ? item.id : undefined)}
						quality={item.quality}
						selected={worn === item.id}
					>
						<FlairPicture item={item} kind={kind} owner={owner} />
					</ChoiceTile>
				);
			})}
		</div>
	);
}

/**
 * The Wardrobe tiles of one kind: the empty slot, then every item. An owned
 * one goes on with a press; a locked one says where it is sold.
 */
function WardrobeChoices({
	equipped,
	kind,
	onLocked,
	onPick,
	owned,
	pending,
}: {
	equipped: WardrobeLoadout;
	kind: WardrobeKind;
	onLocked: (note: LockedNote) => void;
	onPick: (itemId: string | null) => void;
	owned: ReadonlySet<string>;
	pending: boolean;
}) {
	return (
		<div className="flex max-h-[50vh] flex-wrap gap-2 overflow-y-auto pt-1">
			<ChoiceTile
				disabled={pending}
				name="Empty slot"
				onClick={() => onPick(null)}
				selected={equipped[kind] === undefined}
			>
				<CircleSlashIcon className="size-6 text-muted-foreground" />
			</ChoiceTile>
			{WARDROBE.filter((i) => i.kind === kind).map((item) => {
				const mine = owned.has(item.id);
				return (
					<ChoiceTile
						disabled={pending}
						key={item.id}
						locked={!mine}
						lockText={mine ? undefined : formatPlay(HOURS[item.kind])}
						name={plainText(item.name)}
						note={mine ? "Owned" : undefined}
						onClick={() =>
							mine ? onPick(item.id) : onLocked(wardrobeNote(item))
						}
						selected={equipped[kind] === item.id}
					>
						<WardrobePicture item={item} />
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
	onClose,
	onEquip,
	onWardrobe,
	wardrobeEquipped,
	wardrobeOwned,
}: {
	slot: LookSlot | null;
	self: FlairSelf;
	owned: ReadonlySet<string>;
	equipped: FlairLoadout;
	pending: boolean;
	onClose: () => void;
	onEquip: (kind: FlairKind, itemId: string | null) => void;
	onWardrobe: (kind: WardrobeKind, itemId: string | null) => void;
	/** The Wardrobe items the player wears and owns (GET /api/wardrobe). */
	wardrobeEquipped: WardrobeLoadout;
	wardrobeOwned: ReadonlySet<string>;
}) {
	const [trying, setTrying] = useState<{
		kind: FlairKind;
		id: string | null;
	}>();
	const [note, setNote] = useState<LockedNote | null>(null);
	const shopItem = useItemView();
	const popup = useRef<HTMLDivElement>(null);
	/** The worn tile: focus tries an item on, so "Empty slot" took it off. */
	const startAt = () =>
		popup.current?.querySelector<HTMLElement>("button[aria-pressed=true]") ??
		true;
	const close = () => {
		shopItem.close();
		setTrying(undefined);
		setNote(null);
		onClose();
	};
	let body: ReactNode = null;
	if (slot?.source === "flair") {
		const { kind } = slot;
		body = (
			<>
				<SlotPreview
					equipped={equipped}
					kind={kind}
					note={note}
					self={self}
					trying={trying}
				/>
				<FlairChoices
					equipped={equipped}
					kind={kind}
					onKeep={close}
					onLocked={setNote}
					onPick={(id) => {
						onEquip(kind, id);
						close();
					}}
					onTry={(id) => setTrying(id === undefined ? undefined : { id, kind })}
					owned={owned}
					owner={self.steamId}
					pending={pending}
				/>
				<DesignLink kind={kind} />
				<NoteBar
					{...hintsOf(kind, themeHides(equipped, kind))}
					note={openNote(note, owned)}
					onBuy={shopItem.open}
				/>
			</>
		);
	} else if (slot?.source === "wardrobe") {
		const { kind } = slot;
		const mine = WARDROBE.some(
			(i) => i.kind === kind && wardrobeOwned.has(i.id)
		);
		body = (
			<>
				<WardrobeChoices
					equipped={wardrobeEquipped}
					kind={kind}
					onLocked={setNote}
					onPick={(id) => {
						onWardrobe(kind, id);
						close();
					}}
					owned={wardrobeOwned}
					pending={pending}
				/>
				<NoteBar
					note={
						openNote(note, wardrobeOwned) ??
						(mine ? wardrobeHint(kind) : WARDROBE_HINT)
					}
					onBuy={shopItem.open}
				/>
			</>
		);
	}
	return (
		<Dialog
			onOpenChange={(open) => (open ? null : close())}
			open={Boolean(slot)}
		>
			<DialogContent
				className={cn("sm:max-w-2xl", shopItem.contentClass)}
				initialFocus={startAt}
				ref={popup}
			>
				{shopItem.opened ? null : (
					<DialogHeader>
						<DialogTitle>Select item to wear</DialogTitle>
						<DialogDescription>
							{slot ? slotLine(slot) : null}
						</DialogDescription>
					</DialogHeader>
				)}
				{body}
				{shopItem.view}
			</DialogContent>
		</Dialog>
	);
}

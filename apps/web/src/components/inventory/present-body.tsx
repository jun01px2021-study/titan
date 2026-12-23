"use client";

// The window of a Gift Wrap present (#1351, #1778): the wrapped gift, who it
// is from and what to do next. The player who wrapped it also sees what is
// inside; from anybody else the item is already hidden (items/present.ts).
import { plainText } from "@hype/contracts/colour-codes";
import {
	type ItemWrapView,
	PRESENT_NAME,
	presentFrom,
} from "@hype/contracts/gift-wrap";
import { itemTypeName } from "@hype/contracts/item-type-names";
import { Button } from "@hype/ui/components/button";
import {
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { cn } from "@hype/ui/lib/utils";
import { GiftIcon, PackageOpenIcon } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { GiftWrapArt } from "@/components/birthday/gifts/gift-wrap-art";
import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { HoldButton } from "@/components/core/micro/hold-button";
import { itemHref } from "@/components/items/history/item-href";
import { ItemTile } from "@/components/items/item-tile";
import { qualityColor } from "./constants";
import { copyFacts } from "./copy-facts";
import { ItemFullName } from "./item-full-name";
import type { InventoryRow } from "./types";
import {
	ITEM_TITLE,
	type PresentControls,
	type PresentPhase,
} from "./use-present";

import "./present-body.css";

/* The player picker is a chunk of its own, loaded on first open. */
const GiftSendDialog = dynamic(
	() => import("./gift-send-dialog").then((m) => m.GiftSendDialog),
	{ ssr: false }
);

/** One line under the name: whose present it is and what can be done. */
function presentLine(wrap: ItemWrapView, owned: boolean): string {
	if (wrap.self) {
		return "You wrapped this. Send it to someone, or unwrap it yourself. The Gift Wrap stays used.";
	}
	return owned
		? `${presentFrom(wrap)}. Unwrap it to see what is inside. It then shows who gave it to you.`
		: `${presentFrom(wrap)}.`;
}

/** The wrapped gift, large: the item goes in, or the paper comes off. */
function PresentPicture({
	inside,
	phase,
}: {
	/** The item that was just wrapped. */
	inside: InventoryRow | null;
	phase: PresentPhase;
}) {
	return (
		<div
			aria-hidden="true"
			className="relative mx-auto grid shrink-0 place-items-center pt-6 pb-1"
		>
			{inside ? (
				<span className="present-tuck pointer-events-none absolute">
					<ItemTile item={inside} preview={false} size={128} tooltip={false} />
				</span>
			) : null}
			<span className={cn("relative inline-flex", inside && "present-pop")}>
				<GiftWrapArt
					size={168}
					state={phase === "opening" ? "opening" : "wrapped"}
					wrap="kraft"
				/>
			</span>
		</div>
	);
}

/** What is inside: only for the player who wrapped it. */
function Inside({ item }: { item: InventoryRow }) {
	const name = plainText(item.name);
	const facts = copyFacts(item).filter((fact) => fact !== name);
	const color = qualityColor(item.quality);
	return (
		<div className="flex items-center gap-3 rounded-md bg-tint p-3">
			<ItemTile item={item} size="sm" />
			<div className="min-w-0 text-sm">
				<p className="text-muted-foreground text-xs">
					Inside, only you can see this
				</p>
				<p className="break-words font-semibold" style={{ color }}>
					{item.serial ? (
						<Link
							className="hover:underline focus-visible:underline"
							href={itemHref(item.serial)}
						>
							<ItemFullName item={item} />
						</Link>
					) : (
						<ItemFullName item={item} />
					)}
				</p>
				<p className="text-muted-foreground text-xs">
					{[itemTypeName(item.type), ...facts].join(" · ")}
				</p>
			</div>
		</div>
	);
}

/** "Send gift": pick a player and it is theirs. */
function SendPresent({
	id,
	onDone,
	second,
}: {
	id: string;
	onDone: () => void;
	/** Next to a button that matters more. */
	second?: boolean;
}) {
	const [open, setOpen] = useState(false);
	const mounted = useOpenedOnce(open);
	return (
		<>
			<Button
				onClick={() => setOpen(true)}
				size="sm"
				variant={second ? "outline" : undefined}
			>
				<GiftIcon />
				Send gift
			</Button>
			{mounted ? (
				<GiftSendDialog
					id={id}
					onOpenChange={setOpen}
					onSent={() => {
						setOpen(false);
						onDone();
					}}
					open={open}
				/>
			) : null}
		</>
	);
}

function PresentActions({
	id,
	onDone,
	present,
	self,
}: {
	id: string;
	onDone: () => void;
	present: PresentControls;
	self: boolean;
}) {
	const opening = present.phase === "opening";
	return (
		<div className="flex flex-wrap gap-2">
			{self ? (
				<>
					<SendPresent id={id} onDone={onDone} />
					<HoldButton
						disabled={opening}
						onConfirm={present.unwrap}
						size="sm"
						variant="outline"
					>
						<PackageOpenIcon />
						Hold to unwrap
					</HoldButton>
				</>
			) : (
				<>
					<Button busy={opening} onClick={present.unwrap} size="sm">
						<PackageOpenIcon />
						Unwrap
					</Button>
					<SendPresent id={id} onDone={onDone} second />
				</>
			)}
		</div>
	);
}

export function PresentBody({
	item,
	onDone,
	owned,
	present,
	wrap,
}: {
	/** As `asPresent` shows it: your own present is still the item inside. */
	item: InventoryRow;
	onDone: () => void;
	/** It is in your inventory. */
	owned: boolean;
	present: PresentControls;
	wrap: ItemWrapView;
}) {
	// Drawn as the item it is, not as a present.
	const inside = wrap.self ? { ...item, wrap: null } : null;
	return (
		<>
			<DialogHeader>
				<DialogTitle className="outline-none" {...ITEM_TITLE}>
					{PRESENT_NAME}
				</DialogTitle>
				<DialogDescription>{presentLine(wrap, owned)}</DialogDescription>
			</DialogHeader>
			<PresentPicture
				inside={present.phase === "wrapped" ? inside : null}
				phase={present.phase}
			/>
			{inside ? <Inside item={inside} /> : null}
			{owned ? (
				<PresentActions
					id={item.id}
					onDone={onDone}
					present={present}
					self={wrap.self}
				/>
			) : null}
		</>
	);
}

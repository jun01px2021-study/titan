"use client";

// The window of a Gift Wrap present (#1351, #1778): the wrapped gift, who it
// is from and what to do next. The player who wrapped it also sees what is
// inside; from anybody else the item is already hidden (items/present.ts).
import {
	type ItemWrapView,
	PRESENT_NAME,
	PRESENT_TYPE,
	presentFrom,
} from "@hype/contracts/gift-wrap";
import { Button } from "@hype/ui/components/button";
import {
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { cn } from "@hype/ui/lib/utils";
import { BackpackIcon, GiftIcon, PackageOpenIcon } from "lucide-react";
import type { Route } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { GiftWrapArt } from "@/components/birthday/gifts/gift-wrap-art";
import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { HoldButton } from "@/components/core/micro/hold-button";
import { InsideRow } from "@/components/items/inside-row";
import { ItemTile } from "@/components/items/item-tile";
import { insideOf } from "@/components/items/present";
import { useT } from "@/i18n/provider";
import type { Translate } from "@/i18n/translate";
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
function presentLine(wrap: ItemWrapView, owned: boolean, t: Translate): string {
	if (wrap.self) {
		return t(
			"You wrapped this. Send it to someone, or unwrap it yourself. The Gift Wrap stays used."
		);
	}
	return owned
		? `${presentFrom(wrap)}. ${t("Unwrap it to see what is inside. It then shows who gave it to you.")}`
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
	const t = useT();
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
				{t("Send gift")}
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

/** The presents in your inventory, with this one marked (use-asked-item.ts). */
const presentHref = (id: string) =>
	`/inventory/me?category=${PRESENT_TYPE}&show=${id}` as Route;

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
	const t = useT();
	const opening = present.phase === "opening";
	return (
		// On a phone the sheet scrolls, and the next steps stay in view.
		<div
			className="flex flex-wrap gap-2 max-md:sticky max-md:bottom-0 max-md:z-10 max-md:-mx-4 max-md:bg-popover max-md:px-4 max-md:pt-2 max-md:pb-4"
			data-drawer-footer=""
		>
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
						{t("Hold to unwrap")}
					</HoldButton>
				</>
			) : (
				<>
					<Button busy={opening} onClick={present.unwrap} size="sm">
						<PackageOpenIcon />
						{t("Unwrap")}
					</Button>
					<SendPresent id={id} onDone={onDone} second />
				</>
			)}
			<Button
				nativeButton={false}
				onClick={onDone}
				render={<Link href={presentHref(id)} />}
				size="sm"
				variant="ghost"
			>
				<BackpackIcon />
				{t("Show in inventory")}
			</Button>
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
	/** As `asKnown` gives it: your own present is still the item inside. */
	item: InventoryRow;
	onDone: () => void;
	/** It is in your inventory. */
	owned: boolean;
	present: PresentControls;
	wrap: ItemWrapView;
}) {
	const t = useT();
	// Drawn as the item it is, not as a present.
	const inside = insideOf(item);
	return (
		<>
			<DialogHeader>
				<DialogTitle className="outline-none" {...ITEM_TITLE}>
					{PRESENT_NAME}
				</DialogTitle>
				<DialogDescription>{presentLine(wrap, owned, t)}</DialogDescription>
			</DialogHeader>
			<PresentPicture
				inside={present.phase === "wrapped" ? inside : null}
				phase={present.phase}
			/>
			{inside ? <InsideRow item={inside} /> : null}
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

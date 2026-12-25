"use client";

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { ExpandIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";

import { preloadBadgeWindow } from "@/components/badges/badge-window-store";

import { CARD_TAB } from "../preview/card-tab";
import { itemPreviewHandle } from "../preview/handle";
import type { PreviewItem } from "../preview/preview-data";
import { inspectKind } from "./inspect-kind";
import { openItemInspect, preloadItemInspect } from "./inspect-store";

/** Medals only: the medals and their art load with it. */
const MedalRequest = dynamic(
	() => import("./medal-request").then((m) => m.MedalRequest),
	{ ssr: false }
);

/** The popover is TF2's dark panel in both site themes. */
const IN_POPOVER =
	"h-9 w-full bg-[#776b5f]/35 text-[#ebe2ca] hover:bg-[#8c7f71] focus-visible:outline-[#99ccff]";

type Place = "popover" | "window";

/** What Inspect was pressed in closes first (`onOpen` is the window's). */
function closeOpener(onOpen: (() => void) | undefined) {
	if (itemPreviewHandle.isOpen) {
		itemPreviewHandle.close();
	}
	onOpen?.();
}

function InspectButton({
	busy,
	onPress,
	onReach,
	place,
}: {
	busy?: boolean;
	onPress: () => void;
	/** It was pointed at or focused: the 3D starts to load. */
	onReach: () => void;
	place: Place;
}) {
	const popover = place === "popover";
	const button = (
		<Button
			{...(popover ? { [CARD_TAB]: "" } : undefined)}
			busy={busy}
			className={cn(popover && IN_POPOVER)}
			onClick={onPress}
			onFocus={onReach}
			onPointerEnter={onReach}
			size="sm"
		>
			<ExpandIcon />
			Inspect
		</Button>
	);
	return popover ? <div className="item-tip-extra">{button}</div> : button;
}

/** Opens the medal view the site already has, on this medal. */
function MedalButton({
	item,
	onOpen,
	place,
}: {
	item: PreviewItem;
	onOpen?: () => void;
	place: Place;
}) {
	const [reached, setReached] = useState(false);
	const [pressed, setPressed] = useState(false);
	const reach = () => {
		setReached(true);
		preloadBadgeWindow();
	};
	return (
		<>
			<InspectButton
				busy={pressed}
				onPress={() => {
					reach();
					setPressed(true);
				}}
				onReach={reach}
				place={place}
			/>
			{reached ? (
				<MedalRequest
					item={item}
					onDone={(opened) => {
						setPressed(false);
						if (opened) {
							closeOpener(onOpen);
						}
					}}
					pressed={pressed}
				/>
			) : null}
		</>
	);
}

/**
 * Opens an item large (#2037): the one Inspect button of the item popover and
 * the item window, with the look of the medals' one. What it was pressed in
 * closes first, so closing the viewer lands on the same spot of the page.
 * Nothing in 3D loads before the button is pointed at, focused or pressed. An
 * item that is only a picture has no button.
 */
export function ItemInspectButton({
	item,
	onOpen,
	place,
	weapon,
}: {
	item: PreviewItem;
	/** Closes the item window the button is in. */
	onOpen?: () => void;
	place: Place;
	/** The kept weapon of the copy, once it is read. */
	weapon?: { defindex: number | null } | null;
}) {
	const kind = inspectKind(item, weapon);
	if (!kind) {
		return null;
	}
	return kind === "medal" ? (
		<MedalButton item={item} onOpen={onOpen} place={place} />
	) : (
		<InspectButton
			onPress={() => {
				closeOpener(onOpen);
				openItemInspect(item);
			}}
			onReach={preloadItemInspect}
			place={place}
		/>
	);
}

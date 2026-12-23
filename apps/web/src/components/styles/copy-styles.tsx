"use client";

// The styles of a copy (#1678) where only its id is known: the medal window
// and the title worn in the loadout. They read the copy the item window reads,
// so a change shows in all of them at once.
import { levelSuffix, shownStyleLevel } from "@hype/contracts/item-styles";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { SwatchBookIcon } from "lucide-react";
import { useState } from "react";

import type { LoadoutSlotView } from "@/components/inventory/types";
import { useInspect } from "@/components/inventory/use-inspect";

import { StylePicker } from "./style-picker";

/** The level the copy shows after its name (" Lv 5"), if it shows one. */
export function CopyLevel({ copyId }: { copyId: string }) {
	const { data } = useInspect(copyId);
	return <>{levelSuffix(shownStyleLevel(data?.item.styles))}</>;
}

/** The style picker of the copy; nothing for anyone but its owner. */
export function CopyStyles({ copyId }: { copyId: string }) {
	const { data } = useInspect(copyId);
	return data ? (
		<StylePicker item={data.item} owned={Boolean(data.actions)} />
	) : null;
}

/** The Title slot also names the copy that is worn (#1678). */
type WornSlotView = LoadoutSlotView & { copyId?: string | null };

/**
 * Beside the Title slot of the loadout: opens the styles of the worn copy.
 * Nothing for an empty slot and a title without a style to pick.
 */
export function TitleStyleButton({ slot }: { slot: WornSlotView }) {
	const [open, setOpen] = useState(false);
	const copyId = slot.item ? (slot.copyId ?? null) : null;
	const { data } = useInspect(copyId);
	if (!(copyId && data?.actions && data.item.styles?.offered.length)) {
		return null;
	}
	// A title just put on is shown before the server has named its copy.
	if (data.item.itemId !== slot.item?.itemId) {
		return null;
	}
	return (
		<>
			<Button
				aria-haspopup="dialog"
				className="self-center"
				onClick={() => setOpen(true)}
				size="sm"
				variant="outline"
			>
				<SwatchBookIcon />
				Style
			</Button>
			<Dialog onOpenChange={setOpen} open={open}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Title style</DialogTitle>
						<DialogDescription>
							How your title looks beside your name, here and in game.
						</DialogDescription>
					</DialogHeader>
					<CopyStyles copyId={copyId} />
				</DialogContent>
			</Dialog>
		</>
	);
}

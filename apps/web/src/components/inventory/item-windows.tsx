"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useOpenedOnce } from "@/components/core/lazy-dialog";
import type { GridView } from "./grid-view";
import type { useNewItems } from "./new-items";
import type { InventoryRow } from "./types";
import {
	askedWindow,
	closeWindow,
	dismissWindow,
	openWindow,
} from "./window-steps";

/* The inspect dialog (and its owner actions) loads the first time it opens. */
const InspectDialog = dynamic(
	() => import("./inspect-dialog").then((m) => m.InspectDialog),
	{ ssr: false }
);

/* And the copies behind a grouped tile (#1624). */
const ItemCopiesDialog = dynamic(
	() => import("./item-copies-dialog").then((m) => m.ItemCopiesDialog),
	{ ssr: false }
);

const ITEM_ID = /^[a-f0-9]{24}$/i;

/** The item whose window the address asks for (`?inspect=`). */
export function useInspecting(): string | null {
	const asked = useSearchParams().get("inspect") ?? "";
	return ITEM_ID.test(asked) ? asked : null;
}

/** The grouped tile whose copies are listed; kept while its window closes. */
export function useCopiesWindow() {
	const [item, setItem] = useState<InventoryRow | null>(null);
	const asked = useSearchParams().get("copies");
	const id = item?.id;
	// After a reload the tile is not known any more: no window to show.
	useEffect(() => {
		if (asked && asked !== id && askedWindow("copies") === asked) {
			closeWindow("copies");
		}
	}, [asked, id]);
	return {
		item,
		open: Boolean(asked) && asked === id,
		show: (row: InventoryRow) => {
			setItem(row);
			openWindow("copies", row.id);
		},
	};
}

/** A click on a tile: its copies when it stands for more than one, else it. */
export function openItem(
	row: InventoryRow,
	grouped: boolean,
	copies: ReturnType<typeof useCopiesWindow>,
	fresh: ReturnType<typeof useNewItems>
) {
	if (grouped && row.count > 1) {
		copies.show(row);
		return;
	}
	// A grouped row does not say whether its copy is new.
	fresh.inspect(row.id, grouped ? fresh.count > 0 : row.unseen === true);
}

/** The copies behind a grouped tile, and the item window. */
export function ItemWindows({
	copies,
	inspecting,
	onInspect,
	user,
	view,
}: {
	copies: ReturnType<typeof useCopiesWindow>;
	inspecting: string | null;
	onInspect: (id: string, unseen: boolean) => void;
	user: string;
	view: GridView;
}) {
	const inspectMounted = useOpenedOnce(inspecting !== null);
	return (
		<>
			{copies.item ? (
				<ItemCopiesDialog
					item={copies.item}
					key={copies.item.id}
					onDismiss={() => dismissWindow("copies")}
					onGone={() => closeWindow("copies")}
					onPick={(copy) => onInspect(copy.id, copy.unseen === true)}
					// Out of the way of the item window; back when that closes.
					open={copies.open && inspecting === null}
					user={user}
					view={view}
				/>
			) : null}
			{inspectMounted ? (
				<InspectDialog
					id={inspecting}
					onDismiss={() => dismissWindow("inspect")}
					onOpenChange={(open) => (open ? null : closeWindow("inspect"))}
				/>
			) : null}
		</>
	);
}

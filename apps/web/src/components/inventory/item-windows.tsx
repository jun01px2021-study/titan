"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useOpenedOnce } from "@/components/core/lazy-dialog";
import type { GridView } from "./grid-view";
import type { useNewItems } from "./new-items";
import type { InventoryRow } from "./types";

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

/** The grouped tile whose copies are listed; kept while its window closes. */
export function useCopiesWindow() {
	const [item, setItem] = useState<InventoryRow | null>(null);
	const [open, setOpen] = useState(false);
	return {
		item,
		open,
		setOpen,
		show: (row: InventoryRow) => {
			setItem(row);
			setOpen(true);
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
	onInspectClose,
	user,
	view,
}: {
	copies: ReturnType<typeof useCopiesWindow>;
	inspecting: string | null;
	onInspect: (id: string, unseen: boolean) => void;
	onInspectClose: () => void;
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
					onOpenChange={copies.setOpen}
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
					onOpenChange={(open) => (open ? null : onInspectClose())}
				/>
			) : null}
		</>
	);
}

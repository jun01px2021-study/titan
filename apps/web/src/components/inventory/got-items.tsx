"use client";

import { buttonVariants } from "@hype/ui/components/button";
import type { Route } from "next";
import Link from "next/link";
import { useT } from "@/i18n/provider";

import { ItemActButton } from "./item-act-button";

export interface GotItem {
	/**
	 * The player's own copy: the button acts on it and on no other. Null: which
	 * one arrived is not known, so there is only the way to the inventory.
	 */
	copyId?: string | null;
	itemId: string;
}

/** The inventory at what just arrived: that item, or all that is new. */
export function gotHref(items: readonly GotItem[]): Route {
	const kinds = new Set(items.map(({ itemId }) => itemId));
	const [only] = kinds;
	const query =
		kinds.size === 1 && only ? `item=${encodeURIComponent(only)}` : "new=1";
	return `/inventory?${query}` as Route;
}

/**
 * The buttons after items arrived (a trade, an auction, a present, a craft):
 * "Open", "Use" or "Equip" for a single item, right there, and the way to
 * what arrived in the inventory (#2030). Every place where a player gets
 * something uses it (#2058). Place it in a row of buttons.
 */
export function GotItems({
	act = "default",
	items,
	link = "outline",
	onLeave,
	size = "default",
}: {
	/** The look of the action. */
	act?: "default" | "secondary";
	items: readonly GotItem[];
	/** The look of the link. */
	link?: "ghost" | "outline";
	/** Closes the window these buttons are in. */
	onLeave?: () => void;
	size?: "default" | "lg" | "sm";
}) {
	const t = useT();
	const [only] = items;
	if (!only) {
		return null;
	}
	return (
		<>
			{items.length === 1 && only.copyId !== null ? (
				<ItemActButton
					copyId={only.copyId}
					itemId={only.itemId}
					onLeave={onLeave}
					size={size}
					variant={act}
				/>
			) : null}
			<Link
				className={buttonVariants({ size, variant: link })}
				href={gotHref(items)}
				onNavigate={onLeave}
			>
				{t("Show in inventory")}
			</Link>
		</>
	);
}

"use client";

// "How to get it" (#1622): every way to get an item. A long list shows its
// first lines on a phone and opens in full in a drawer from the bottom.
import type { CatalogItemStatus } from "@hype/contracts/item-catalog";
import type { CatalogWay } from "@hype/contracts/item-catalog-schemas";
import { Button } from "@hype/ui/components/button";
import dynamic from "next/dynamic";
import { useState } from "react";

import { useOpenedOnce } from "@/components/core/lazy-dialog";

import { WayGroups } from "./way-groups";

/* The phone's drawer is a chunk of its own, loaded on first open. */
const WaysSheet = dynamic(
	() => import("./ways-sheet").then((m) => m.WaysSheet),
	{ ssr: false }
);

/** Lines a phone shows before "All 9 ways". */
const PHONE_WAYS = 4;

export function HowToGetList({
	name,
	status,
	ways,
}: {
	/** The item's name, for the drawer's title. */
	name: string;
	status: CatalogItemStatus;
	ways: readonly CatalogWay[];
}) {
	const [open, setOpen] = useState(false);
	const mounted = useOpenedOnce(open);
	// A button for one more line would take the room of the line itself.
	const long = ways.length > PHONE_WAYS + 1;
	return (
		<div className="mt-3">
			<WayGroups
				phoneMax={long ? PHONE_WAYS : undefined}
				status={status}
				ways={ways}
			/>
			{long ? (
				<Button
					className="mt-2 w-full md:hidden"
					onClick={() => setOpen(true)}
					variant="secondary"
				>
					All {ways.length} ways
				</Button>
			) : null}
			{mounted ? (
				<WaysSheet
					name={name}
					onOpenChange={setOpen}
					open={open}
					status={status}
					ways={ways}
				/>
			) : null}
		</div>
	);
}

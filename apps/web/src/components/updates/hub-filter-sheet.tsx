"use client";

import type { Route } from "next";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";

import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { FiltersButton } from "@/components/site/filters-button";

/* The phone's filter sheet is a chunk of its own, loaded on first open. */
const FilterSheet = dynamic(
	() => import("@/components/site/filter-sheet").then((m) => m.FilterSheet),
	{ ssr: false }
);

/**
 * The label and year filters of the list on a phone: a Filters button that
 * opens them in the shared sheet from the bottom. They are links, so each
 * pick loads its own address and the sheet stays open over the new list.
 */
export function HubFilterSheet({
	active,
	children,
	clearHref,
	showLabel,
}: {
	/** Filters that are on now (label, year). */
	active: number;
	/** The label and year links. */
	children: ReactNode;
	/** The list's address without a label or year. */
	clearHref: Route;
	showLabel: string;
}) {
	const router = useRouter();
	const [open, setOpen] = useState(false);
	const mounted = useOpenedOnce(open);
	return (
		<>
			<FiltersButton
				active={active}
				className="md:hidden"
				onClick={() => setOpen(true)}
			/>
			{mounted ? (
				<FilterSheet
					canClear={active > 0}
					onClear={() => router.push(clearHref, { scroll: false })}
					onOpenChange={setOpen}
					open={open}
					showLabel={showLabel}
				>
					<div className="space-y-4 pb-2">{children}</div>
				</FilterSheet>
			) : null}
		</>
	);
}

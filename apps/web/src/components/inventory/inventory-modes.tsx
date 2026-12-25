"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { Alert, AlertDescription, AlertTitle } from "@hype/ui/components/alert";
import { Button } from "@hype/ui/components/button";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@hype/ui/components/tooltip";
import { useMutation } from "@tanstack/react-query";
import {
	HeartIcon,
	ShoppingCartIcon,
	Trash2Icon,
	XIcon,
	ZapIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { creditsToastIcon } from "@/components/core/credits-toast";
import { INVENTORY_PAGES } from "@/config/inventory-pages";
import { api } from "@/lib/api-client";
import { formatCredits } from "@/lib/format";
import { toast } from "@/lib/toast";
import { ANY, withCategory } from "./category-url";
import { toastError, useInvalidateInventory } from "./hooks";
import type { InventoryMode, InventoryRow } from "./types";
import { useFavourite } from "./use-favourite";

const MODES: {
	mode: InventoryMode;
	hint: string;
	icon: typeof HeartIcon;
}[] = [
	{
		hint: "Quicksell mode: click on an item to instantly sell it back to the shop",
		icon: ShoppingCartIcon,
		mode: "sell",
	},
	{
		hint: "Quick delete mode: click on an item to instantly and permanently delete it. Badges, medals, bounty heads, pets, awarded titles and rewards you earned can't be deleted",
		icon: Trash2Icon,
		mode: "delete",
	},
	{
		hint: "Quick favourite mode: click on an item to instantly (un)favourite it",
		icon: HeartIcon,
		mode: "favourite",
	},
	{
		hint: "Speed favourite mode: similar items are grouped together; click to (un)favourite every copy. Unusual and Shiny copies are groups of their own",
		icon: ZapIcon,
		mode: "group",
	},
];

/** What a click on an item does in the quick modes. */
export function useQuickAction(mode: InventoryMode) {
	const invalidate = useInvalidateInventory();
	const favourite = useFavourite();
	const leave = useMutation({
		mutationFn: async (row: InventoryRow) => {
			if (mode === "sell") {
				const res = await api.post<{ payout: number }>(
					`/api/inventory/items/${row.id}/sell`
				);
				return `${row.quality} ${plainText(row.name)} was successfully sold for ${formatCredits(res.payout, { unit: true })}.`;
			}
			await api.delete(`/api/inventory/items/${row.id}`);
			return `${row.quality} ${plainText(row.name)} was deleted.`;
		},
		onError: toastError,
		onSuccess: (message) => {
			toast.success(message, {
				icon: mode === "sell" ? creditsToastIcon : undefined,
			});
			// A sold or deleted item stays locked until it is off the list.
			return invalidate();
		},
	});
	return {
		/** The item that is being sold or deleted. */
		pendingId: leave.isPending ? leave.variables.id : undefined,
		run: (row: InventoryRow) =>
			mode === "sell" || mode === "delete"
				? leave.mutate(row)
				: favourite(row, mode === "group"),
	};
}

/** Where a mode is, with the search and filters in use now; the category starts over. */
function useModeHref() {
	const query = withCategory(useSearchParams().toString(), ANY);
	return (mode: InventoryMode) =>
		`${INVENTORY_PAGES[mode].path}${query}` as Route;
}

/** Says which quick mode is on, with the way out. */
export function ModeAlert({ mode }: { mode: InventoryMode }) {
	const hrefOf = useModeHref();
	const activeMode = MODES.find((m) => m.mode === mode);
	const { title } = INVENTORY_PAGES[mode];
	return activeMode ? (
		<Alert className="mb-4">
			<activeMode.icon />
			<AlertTitle>{title}</AlertTitle>
			<AlertDescription className="flex flex-wrap items-center justify-between gap-2">
				{activeMode.hint}
				<Button
					nativeButton={false}
					render={<Link href={hrefOf("inspect")} />}
					size="sm"
					variant="outline"
				>
					<XIcon />
					Exit {title.toLowerCase()}
				</Button>
			</AlertDescription>
		</Alert>
	) : null;
}

/** The buttons that switch a quick mode on and off. */
export function ModeToggles({ mode }: { mode: InventoryMode }) {
	const hrefOf = useModeHref();
	return (
		<div className="flex items-center gap-1">
			{MODES.map((m) => (
				<Tooltip key={m.mode}>
					<TooltipTrigger
						render={
							<Button
								aria-label={INVENTORY_PAGES[m.mode].title}
								nativeButton={false}
								render={
									<Link href={hrefOf(mode === m.mode ? "inspect" : m.mode)} />
								}
								size="icon-sm"
								variant={mode === m.mode ? "default" : "outline"}
							/>
						}
					>
						<m.icon />
					</TooltipTrigger>
					<TooltipContent>{m.hint}</TooltipContent>
				</Tooltip>
			))}
		</div>
	);
}

"use client";

import type { CasinoItem, CasinoStakeGroups } from "@hype/contracts/casino";
import { Button } from "@hype/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { DicesIcon } from "lucide-react";
import { api } from "@/lib/api-client";
import { formatNumber } from "@/lib/format";
import { toast } from "@/lib/toast";
import { copiesOf } from "./pick-limit";
import { pickByValue, QUICK_SHARES, quickShare } from "./quick-stake";

/**
 * Chip sizes, then 10%, 50% and All of `max` whole units (tickets, tries).
 * Chips above `max` are off; the chosen chip is filled.
 */
export function QuickAmounts({
	chips,
	label,
	max,
	onChange,
	value,
}: {
	chips: readonly number[];
	/** What the buttons choose, for screen readers ("Tickets"). */
	label: string;
	max: number;
	onChange: (amount: number) => void;
	value: number;
}) {
	return (
		<fieldset aria-label={label} className="flex flex-wrap gap-1">
			{chips.map((chip) => (
				<Button
					aria-pressed={value === chip}
					className="min-w-11 tabular-nums"
					disabled={chip > max}
					key={chip}
					onClick={() => onChange(chip)}
					size="sm"
					type="button"
					variant={value === chip ? "default" : "outline"}
				>
					{formatNumber(chip)}
				</Button>
			))}
			{QUICK_SHARES.map(({ label: name, share }) => {
				const amount = quickShare(max, share);
				return (
					<Button
						className="min-w-11"
						disabled={amount === 0}
						key={name}
						onClick={() => onChange(amount)}
						size="sm"
						type="button"
						variant="secondary"
					>
						{name}
					</Button>
				);
			})}
		</fieldset>
	);
}

/**
 * 10%, 50% or All of the value of the player's stakeable items, picked at
 * random (only items the server lets a game take, so favourites and items
 * already held by a game are never in it). Replaces the current pick.
 */
export function QuickItemPick({
	maxItems,
	onPick,
}: {
	maxItems?: number;
	onPick: (items: CasinoItem[]) => void;
}) {
	const pick = useMutation({
		mutationFn: async (share: number) => {
			const { groups } = await api.get<CasinoStakeGroups>(
				"/api/casino/stake-items/all"
			);
			return pickByValue(copiesOf(groups), share, maxItems);
		},
		onError: (error) => toast.error(error.message),
		onSuccess: (items, share) => {
			if (items.length === 0) {
				toast.error(
					share >= 1
						? "You have no items a game can take."
						: "Each of your items is worth more than that share."
				);
			}
			onPick(items);
		},
	});
	return (
		<div className="flex flex-wrap items-center gap-1.5">
			<span className="inline-flex items-center gap-1 text-muted-foreground text-xs">
				<DicesIcon className="size-3.5" />
				Random pick by value
			</span>
			<fieldset aria-label="Random pick by value" className="flex gap-1">
				{QUICK_SHARES.map(({ label, share }) => (
					<Button
						busy={pick.isPending}
						className="min-w-11"
						key={label}
						onClick={() => pick.mutate(share)}
						size="sm"
						type="button"
						variant="secondary"
					>
						{label}
					</Button>
				))}
			</fieldset>
		</div>
	);
}

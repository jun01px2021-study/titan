"use client";

import type { ChemistryProgressView } from "@hype/contracts/chemistry";
import { MAX_BUY_AMOUNT } from "@hype/contracts/commerce";
import { canBeUnusual } from "@hype/contracts/unusual-effects";
import { Button } from "@hype/ui/components/button";
import { Checkbox } from "@hype/ui/components/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Label } from "@hype/ui/components/label";
import { useState } from "react";

import {
	toastBought,
	useItemPurchase,
} from "@/components/commerce/use-item-purchase";
import { AmountControl } from "@/components/core/amount-control";
import { Credits } from "@/components/core/num";
import { clampAmount } from "@/lib/amount";

import { useAddCopies } from "./hooks";

/**
 * Pour copies into a running set: how many, the running total, confirm. The
 * copies the player does not have yet are bought here in one go (#1823).
 */
export function AddCopiesDialog({
	onOpenChange,
	run,
}: {
	onOpenChange: (open: boolean) => void;
	run: ChemistryProgressView | null;
}) {
	return (
		<Dialog onOpenChange={onOpenChange} open={run !== null}>
			<DialogContent className="sm:max-w-md">
				{run ? (
					<AddCopiesForm onDone={() => onOpenChange(false)} run={run} />
				) : null}
			</DialogContent>
		</Dialog>
	);
}

const copies = (n: number) => `${n} ${n === 1 ? "copy" : "copies"}`;

function AddCopiesForm({
	onDone,
	run,
}: {
	onDone: () => void;
	run: ChemistryProgressView;
}) {
	const [includeProtected, setIncludeProtected] = useState(false);
	const room = run.needed - run.added;
	const available = run.eligible + (includeProtected ? run.protectedCopies : 0);
	const max = Math.min(room, available);
	// null: all of them, also after more were bought.
	const [count, setCount] = useState<number | null>(null);
	const value = max === 0 ? 0 : clampAmount(count ?? max, 1, max);
	const add = useAddCopies(onDone);
	const { name } = run.target;

	return (
		<>
			<DialogHeader>
				<DialogTitle>Add copies of {name}</DialogTitle>
				<DialogDescription>
					You own {copies(run.eligible)} you can add
					{run.protectedCopies > 0
						? `, plus ${run.protectedCopies} favourited or equipped`
						: ""}
					. The set takes {room} more.
					{canBeUnusual(run.target.type)
						? " Unusual and Shiny copies are never added."
						: " Shiny copies are never added."}
				</DialogDescription>
			</DialogHeader>
			<div className="space-y-4">
				{max > 0 ? (
					<AmountControl
						className="max-sm:w-full sm:w-72"
						label="Copies to add"
						limit={max}
						most={max}
						onChange={setCount}
						value={value}
					/>
				) : null}
				{run.protectedCopies > 0 ? (
					<div className="flex items-start gap-2">
						<Checkbox
							checked={includeProtected}
							id="chem-protected"
							onCheckedChange={(checked) => {
								setIncludeProtected(checked === true);
								setCount(null);
							}}
						/>
						<Label
							className="font-normal leading-snug"
							htmlFor="chem-protected"
						>
							Also add my favourited copies and the copy I have equipped
						</Label>
					</div>
				) : null}
				<BuyMissing itemId={run.target.itemId} missing={room - available} />
				<p className="font-display text-2xl tabular-nums">
					{run.added + value} of {run.needed}
				</p>
				<p className="text-muted-foreground text-sm">
					{value > 0
						? `Pour ${copies(value)} of ${name} into the ${run.rarity} set? They are destroyed and cannot come back out.`
						: "You have no copies of this item to add."}
				</p>
			</div>
			<DialogFooter>
				<Button
					busy={add.isPending}
					disabled={value < 1}
					onClick={() =>
						add.mutate({ count: value, id: run.id, includeProtected })
					}
				>
					Add {copies(value)}
				</Button>
			</DialogFooter>
		</>
	);
}

/** Buys the copies the set still needs, when the shop sells the item. */
function BuyMissing({ itemId, missing }: { itemId: string; missing: number }) {
	const amount = Math.min(missing, MAX_BUY_AMOUNT);
	const buying = useItemPurchase(
		missing > 0 ? itemId : null,
		toastBought,
		amount
	);
	if (missing <= 0 || !buying.item?.purchasable) {
		return null;
	}
	const total = buying.item.salePrice * amount;
	const affordable = buying.credits >= total;
	return (
		<div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted px-3 py-2.5 text-sm">
			<p>
				You are {copies(missing)} short.
				{missing > amount ? ` The shop sells ${amount} at a time.` : ""}
			</p>
			<Button
				busy={buying.buyPending}
				disabled={!affordable}
				onClick={buying.onBuy}
				variant="secondary"
			>
				{affordable
					? `Buy ${missing > amount ? amount : `the ${amount} missing`}`
					: "Not enough credits"}{" "}
				·
				<Credits cents={total} />
			</Button>
		</div>
	);
}

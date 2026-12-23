"use client";

import {
	SUPPLY_DROP_LIMITS,
	type SupplyDropAdmin,
	type SupplyDropPoolEntry,
} from "@hype/contracts/supply-drop";
import { Button } from "@hype/ui/components/button";
import { FieldError } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { type ReactNode, useId, useState } from "react";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { api } from "@/lib/api-client";
import { isSubmitEnter } from "@/lib/keys";
import { ItemThumb, itemName } from "./item-thumb";
import { dayLabel } from "./rotation-format";
import { ROTATION_API, useRotationWrite } from "./use-rotation";

const WHOLE = /^\d+$/;

/** The typed weight: null = the rarity's, a number, or "bad" when invalid. */
function readWeight(value: string): number | null | "bad" {
	const v = value.trim();
	if (v === "") {
		return null;
	}
	const n = WHOLE.test(v) ? Number(v) : Number.NaN;
	return n >= SUPPLY_DROP_LIMITS.weight.min &&
		n <= SUPPLY_DROP_LIMITS.weight.max
		? n
		: "bad";
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
	return (
		<div>
			<dt className="text-muted-foreground">{label}</dt>
			<dd className="font-medium tabular-nums">{value}</dd>
		</div>
	);
}

/**
 * One pool item: why it cannot be picked, its last drop, market value and
 * drop price; its weight is edited in place (empty = its rarity's weight).
 */
export function PoolRow({
	entry,
	today,
	rarityWeight,
}: {
	entry: SupplyDropPoolEntry;
	today: string;
	/** Weight of the item's rarity (null: a rarity drops never hold). */
	rarityWeight: number | null;
}) {
	const weightId = useId();
	const name = itemName(entry);
	const saved = entry.weight === null ? "" : String(entry.weight);
	const [weight, setWeight] = useState(saved);
	const typed = readWeight(weight);
	const url = `${ROTATION_API}/pool/${entry.id}`;
	const patch = useRotationWrite(
		(next: number | null) => api.patch<SupplyDropAdmin>(url, { weight: next }),
		(next) =>
			next === null
				? `${name} uses its rarity's weight again`
				: `${name}: weight ${next}`
	);
	const remove = useRotationWrite(
		() => api.delete<SupplyDropAdmin>(url),
		() => `${name} left the drop pool`
	);
	const commit = () => {
		if (typed !== "bad" && weight.trim() !== saved && !patch.isPending) {
			patch.mutate(typed);
		}
	};
	return (
		<li className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-tint p-2">
			<div className="min-w-48 flex-1">
				<ItemThumb item={entry}>
					<p
						className={
							entry.blocked
								? "text-warning text-xs"
								: "text-muted-foreground text-xs"
						}
					>
						{entry.blocked ?? "Can be picked"}
					</p>
				</ItemThumb>
			</div>
			<dl className="grid grid-cols-3 gap-x-4 text-xs">
				<Stat
					label="Last drop"
					value={
						entry.lastDropDay ? dayLabel(entry.lastDropDay, today) : "Never"
					}
				/>
				<Stat
					label="Market"
					value={
						entry.marketValue === null ? (
							"Too few sales"
						) : (
							<CurrencyAmount amount={entry.marketValue} currency="credits" />
						)
					}
				/>
				<Stat
					label="Drop price"
					value={
						entry.price === null ? (
							"None"
						) : (
							<CurrencyAmount amount={entry.price} currency={entry.currency} />
						)
					}
				/>
			</dl>
			<div className="w-32 space-y-0.5">
				<Label className="text-xs" htmlFor={weightId}>
					Weight
				</Label>
				<Input
					aria-describedby={`${weightId}-hint`}
					aria-invalid={typed === "bad" || undefined}
					autoComplete="off"
					className="h-8 tabular-nums"
					disabled={patch.isPending}
					id={weightId}
					inputMode="numeric"
					onBlur={commit}
					onChange={(e) => setWeight(e.target.value)}
					onKeyDown={(e) => {
						if (isSubmitEnter(e)) {
							commit();
						}
						if (e.key === "Escape") {
							setWeight(saved);
						}
					}}
					placeholder={rarityWeight === null ? "" : String(rarityWeight)}
					value={weight}
				/>
				{typed === "bad" ? (
					<FieldError id={`${weightId}-hint`}>
						0 to {SUPPLY_DROP_LIMITS.weight.max}, or empty
					</FieldError>
				) : (
					<p className="text-muted-foreground text-xs" id={`${weightId}-hint`}>
						{weight.trim() === ""
							? `Rarity default${rarityWeight === null ? "" : ` (${rarityWeight})`}`
							: "Own weight"}
					</p>
				)}
			</div>
			<Button
				className="ml-auto"
				disabled={remove.isPending}
				onClick={() => remove.mutate(undefined)}
				size="sm"
				variant="ghost"
			>
				Remove
			</Button>
		</li>
	);
}

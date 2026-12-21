"use client";

import { formatSpan } from "@hype/contracts/contract-time";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import type { ReactNode } from "react";
import { LocalTime } from "./hub-clock";
import {
	displayState,
	endingSoonest,
	ms,
	openCount,
	readyIds,
} from "./hub-model";
import type { ContractsTab } from "./hub-tabs";
import { questSlots } from "./hub-words";
import { kindLabel } from "./kind-meta";
import type { ContractsHub, HubActions } from "./types";

function Cell({
	label,
	value,
	note,
	tone,
	action,
}: {
	label: string;
	value: ReactNode;
	note: ReactNode;
	tone?: string;
	action?: ReactNode;
}) {
	return (
		<div className="flex flex-wrap items-start justify-between gap-2 bg-card px-3 py-3 sm:px-4">
			<div className="min-w-0">
				<dt className="text-muted-foreground text-xs">{label}</dt>
				<dd
					className={cn(
						"mt-1 font-display font-extrabold text-2xl uppercase tabular-nums leading-none",
						tone
					)}
				>
					{value}
				</dd>
				<dd className="mt-1 text-muted-foreground text-xs">{note}</dd>
			</div>
			{action}
		</div>
	);
}

/** The clocks each tab shows beside "Ready to claim". */
const CELLS: Record<ContractsTab, readonly ("soonest" | "restock" | "drop")[]> =
	{
		bounties: ["soonest", "restock"],
		campaign: ["soonest"],
		daily: ["drop"],
	};

const GRID: Record<number, string> = {
	2: "grid-cols-2",
	3: "grid-cols-2 lg:grid-cols-3",
};

function ReadyCell({
	hub,
	nowMs,
	actions,
}: {
	hub: ContractsHub;
	nowMs: number;
	actions: HubActions;
}) {
	const ready = readyIds(hub.contracts, nowMs);
	const claiming = ready.some((id) => actions.pending.includes(id));
	const has = ready.length > 0;
	return (
		<Cell
			action={
				has ? (
					<Button
						className="self-end"
						disabled={claiming}
						onClick={() => actions.onClaim(ready)}
					>
						{ready.length > 1 ? `Claim all ${ready.length}` : "Claim"}
					</Button>
				) : null
			}
			label="Ready to claim"
			note={
				has ? "Paid to your account at once" : "Finished contracts wait here"
			}
			tone={has ? "text-success" : undefined}
			value={ready.length}
		/>
	);
}

function SoonestCell({ hub, nowMs }: { hub: ContractsHub; nowMs: number }) {
	const soonest = endingSoonest(hub.contracts, nowMs);
	const late =
		soonest !== null && displayState(soonest.contract, nowMs) === "late";
	return (
		<Cell
			label={late ? "Late, fee charged in" : "Runs out first"}
			note={
				soonest
					? `${soonest.contract.name || "Contract"} (${kindLabel(soonest.contract)})`
					: "Nothing is on a clock"
			}
			tone={late ? "text-destructive" : undefined}
			value={soonest ? formatSpan(soonest.endsAt - nowMs) : "None"}
		/>
	);
}

function RestockCell({ hub, nowMs }: { hub: ContractsHub; nowMs: number }) {
	const restock = ms(hub.jobs.nextRestockAt) ?? nowMs;
	return (
		<Cell
			label="Board restocks in"
			note={
				<>
					<LocalTime date={restock} nowMs={nowMs} />, your time
				</>
			}
			value={formatSpan(restock - nowMs)}
		/>
	);
}

function DropCell({ hub, nowMs }: { hub: ContractsHub; nowMs: number }) {
	const drop = ms(hub.quests.nextDropAt);
	const held = openCount(hub.contracts, "quest", nowMs);
	const full = held >= hub.quests.max;
	// No drop time: the next check while you play on Titan drops it.
	let value = "When you play";
	if (full) {
		value = "Slots full";
	} else if (drop !== null && drop > nowMs) {
		value = formatSpan(drop - nowMs);
	}
	return (
		<Cell
			label="Next daily contract in"
			note={
				full ? "Finish one to free a slot" : questSlots(held, hub.quests.max)
			}
			value={value}
		/>
	);
}

/**
 * The clocks of a tab in one row: what can be claimed, and per tab what runs
 * out first, when the bounty board restocks or when the next daily contract
 * drops.
 */
export function HubSummary({
	hub,
	nowMs,
	actions,
	tab = "daily",
}: {
	hub: ContractsHub;
	nowMs: number;
	actions: HubActions;
	tab?: ContractsTab;
}) {
	const cells = CELLS[tab];
	return (
		<dl
			className={cn(
				"grid gap-px overflow-hidden rounded-2xl border bg-border",
				GRID[cells.length + 1]
			)}
		>
			<ReadyCell actions={actions} hub={hub} nowMs={nowMs} />
			{cells.includes("soonest") ? (
				<SoonestCell hub={hub} nowMs={nowMs} />
			) : null}
			{cells.includes("restock") ? (
				<RestockCell hub={hub} nowMs={nowMs} />
			) : null}
			{cells.includes("drop") ? <DropCell hub={hub} nowMs={nowMs} /> : null}
		</dl>
	);
}

"use client";

// One WaveSpawn of a wave (#919): how many, how fast, where, for how many
// credits, and the robot or tank it sends. Folded to one line until opened.

import { Button } from "@hype/ui/components/button";
import { ChevronDownIcon } from "lucide-react";
import { useState } from "react";

import type { SupportMode, WaveSpawn } from "@/lib/mvm/mission";

import {
	KvField,
	ListActions,
	ListField,
	PickField,
	TextField,
	ToggleField,
} from "./fields";
import { SpawnerFields } from "./spawner-fields";

const SUPPORT_OPTIONS = [
	{ label: "No, part of the wave", value: "off" },
	{ label: "Yes, all wave long", value: "unlimited" },
	{ label: "Yes, up to TotalCount", value: "limited" },
] as const satisfies readonly { label: string; value: SupportMode }[];

/** "16 × Soldier, 100 credits" for the folded line. */
function foldedLine(spawn: WaveSpawn): string {
	const { spawner } = spawn;
	let what = "nothing yet";
	if (spawner?.kind === "bot") {
		what = spawner.name || spawner.botClass || spawner.template || "robot";
	} else if (spawner?.kind === "tank") {
		what = "Tank";
	} else if (spawner) {
		what = spawner.node.key;
	}
	const count = spawn.totalCount || "1";
	const credits = spawn.totalCurrency ? `, ${spawn.totalCurrency} credits` : "";
	return `${count} × ${what}${credits}`;
}

export function SpawnCard({
	count,
	index,
	label,
	onChange,
	onDuplicate,
	onMove,
	onRemove,
	spawn,
}: {
	count: number;
	index: number;
	label: string;
	onChange: (spawn: WaveSpawn) => void;
	onDuplicate: () => void;
	onMove: (to: number) => void;
	onRemove: () => void;
	spawn: WaveSpawn;
}) {
	const [open, setOpen] = useState(false);
	const set = (patch: Partial<WaveSpawn>) => onChange({ ...spawn, ...patch });
	return (
		<div className="rounded-lg border bg-background">
			<div className="flex items-center gap-2 p-2">
				<Button
					aria-expanded={open}
					className="min-w-0 flex-1 justify-start"
					onClick={() => setOpen(!open)}
					variant="ghost"
				>
					<ChevronDownIcon
						className={
							open ? "rotate-180 transition-transform" : "transition-transform"
						}
						data-icon="inline-start"
					/>
					<span className="truncate font-medium">{label}</span>
					<span className="truncate text-muted-foreground">
						{foldedLine(spawn)}
					</span>
				</Button>
				<ListActions
					count={count}
					index={index}
					label={label}
					onDuplicate={onDuplicate}
					onMove={onMove}
					onRemove={onRemove}
				/>
			</div>
			{open ? (
				<div className="grid gap-4 border-t p-3">
					<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
						<TextField
							label="Name"
							onChange={(name) => set({ name })}
							placeholder="Used by WaitForAll…"
							value={spawn.name}
						/>
						<ListField
							label="Spawn points (Where)"
							onChange={(where) => set({ where })}
							placeholder="spawnbot, spawnbot_left"
							value={spawn.where}
						/>
						<TextField
							label="Total count"
							numeric
							onChange={(totalCount) => set({ totalCount })}
							value={spawn.totalCount}
						/>
						<TextField
							label="Max active"
							numeric
							onChange={(maxActive) => set({ maxActive })}
							value={spawn.maxActive}
						/>
						<TextField
							label="Spawn count"
							numeric
							onChange={(spawnCount) => set({ spawnCount })}
							value={spawn.spawnCount}
						/>
						<TextField
							label="Credits (TotalCurrency)"
							numeric
							onChange={(totalCurrency) => set({ totalCurrency })}
							value={spawn.totalCurrency}
						/>
						<TextField
							label="Wait before starting (s)"
							numeric
							onChange={(waitBeforeStarting) => set({ waitBeforeStarting })}
							value={spawn.waitBeforeStarting}
						/>
						<TextField
							label="Wait between spawns (s)"
							numeric
							onChange={(waitBetweenSpawns) => set({ waitBetweenSpawns })}
							value={spawn.waitBetweenSpawns}
						/>
						<PickField
							label="Support"
							onChange={(support) => set({ support })}
							options={SUPPORT_OPTIONS}
							value={spawn.support}
						/>
						<TextField
							label="Wait for all spawned"
							onChange={(waitForAllSpawned) => set({ waitForAllSpawned })}
							placeholder="Another spawn's name"
							value={spawn.waitForAllSpawned}
						/>
						<TextField
							label="Wait for all dead"
							onChange={(waitForAllDead) => set({ waitForAllDead })}
							placeholder="Another spawn's name"
							value={spawn.waitForAllDead}
						/>
					</div>
					<ToggleField
						checked={spawn.afterDeath}
						hint="Count the wait from when the last group dies, not from when it spawned."
						label="Wait after death"
						onChange={(afterDeath) => set({ afterDeath })}
					/>
					<SpawnerFields
						allowTank
						onChange={(spawner) => set({ spawner })}
						spawner={spawn.spawner}
					/>
					<KvField
						hint="Warning sounds, outputs, RandomSpawn and rafmod's WaveSpawn keys."
						label="Other WaveSpawn keys"
						nodes={spawn.extra}
						onChange={(extra) => set({ extra })}
					/>
				</div>
			) : null}
		</div>
	);
}

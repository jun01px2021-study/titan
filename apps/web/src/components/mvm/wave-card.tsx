"use client";

// One wave of the mission (#919): its settings, its WaveSpawns in order, and
// a line of what it sends and pays.

import { Button } from "@hype/ui/components/button";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { PlusIcon, TruckIcon } from "lucide-react";

import {
	newTank,
	newWaveSpawn,
	type Wave,
	type WaveSpawn,
	withNewIds,
} from "@/lib/mvm/mission";
import { spawnLabel, summarizeWave } from "@/lib/mvm/mission-checks";

import {
	insertAfter,
	KvField,
	ListActions,
	moveItem,
	TextField,
	ToggleField,
} from "./fields";
import { SpawnCard } from "./spawn-card";

export function WaveCard({
	count,
	index,
	onChange,
	onDuplicate,
	onMove,
	onRemove,
	wave,
}: {
	count: number;
	index: number;
	onChange: (wave: Wave) => void;
	onDuplicate: () => void;
	onMove: (to: number) => void;
	onRemove: () => void;
	wave: Wave;
}) {
	const set = (patch: Partial<Wave>) => onChange({ ...wave, ...patch });
	const setSpawns = (spawns: WaveSpawn[]) => set({ spawns });
	const summary = summarizeWave(wave);
	const label = `Wave ${index + 1}`;
	return (
		<Card>
			<CardHeader className="flex flex-wrap items-center justify-between gap-2">
				<div className="grid gap-0.5">
					<CardTitle>{label}</CardTitle>
					<p className="text-muted-foreground text-xs">
						{summary.robots} robots
						{summary.tanks > 0 ? `, ${summary.tanks} tanks` : ""},{" "}
						{summary.credits} credits
					</p>
				</div>
				<ListActions
					count={count}
					index={index}
					label={label}
					onDuplicate={onDuplicate}
					onMove={onMove}
					onRemove={onRemove}
				/>
			</CardHeader>
			<CardContent className="grid gap-4">
				<div className="grid gap-4 sm:grid-cols-[12rem_1fr] sm:items-start">
					<TextField
						hint="Seconds before the next wave starts on its own"
						label="Wait when done"
						numeric
						onChange={(waitWhenDone) => set({ waitWhenDone })}
						value={wave.waitWhenDone}
					/>
					<div className="grid gap-3">
						<ToggleField
							checked={wave.checkpoint}
							hint="A failed wave restarts from here."
							label="Checkpoint"
							onChange={(checkpoint) => set({ checkpoint })}
						/>
						<ToggleField
							checked={wave.relays}
							hint="Fires wave_start_relay and wave_finished_relay, which open the map's doors on Valve's maps."
							label="Map relays"
							onChange={(relays) => set({ relays })}
						/>
					</div>
				</div>
				<div className="grid gap-2">
					{wave.spawns.map((spawn, i) => (
						<SpawnCard
							count={wave.spawns.length}
							index={i}
							key={spawn.id}
							label={spawnLabel(wave, spawn)}
							onChange={(next) =>
								setSpawns(
									wave.spawns.map((s) => (s.id === spawn.id ? next : s))
								)
							}
							onDuplicate={() =>
								setSpawns(insertAfter(wave.spawns, i, withNewIds(spawn)))
							}
							onMove={(to) => setSpawns(moveItem(wave.spawns, i, to))}
							onRemove={() =>
								setSpawns(wave.spawns.filter((s) => s.id !== spawn.id))
							}
							spawn={spawn}
						/>
					))}
				</div>
				<div className="flex flex-wrap gap-2">
					<Button
						onClick={() => setSpawns([...wave.spawns, newWaveSpawn()])}
						size="sm"
						variant="outline"
					>
						<PlusIcon data-icon="inline-start" />
						Add robots
					</Button>
					<Button
						onClick={() =>
							setSpawns([
								...wave.spawns,
								{
									...newWaveSpawn(),
									maxActive: "1",
									spawnCount: "1",
									spawner: newTank(),
									totalCount: "1",
									where: [],
								},
							])
						}
						size="sm"
						variant="outline"
					>
						<TruckIcon data-icon="inline-start" />
						Add tank
					</Button>
				</div>
				<KvField
					hint="InitWaveOutput, Sound, Description and rafmod's wave keys."
					label="Other wave keys"
					nodes={wave.extra}
					onChange={(extra) => set({ extra })}
				/>
			</CardContent>
		</Card>
	);
}

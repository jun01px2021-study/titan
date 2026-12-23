"use client";

// The settings of one squad of a wave (#919, #1303), a WaveSpawn in the .pop
// file: what comes, how many, where, when and for how many credits.

import type { SupportMode, Wave, WaveSpawn } from "@/lib/mvm/mission";

import { ChipField } from "./chip-field";
import {
	ChoiceField,
	FIELD_GRID,
	Fold,
	Hint,
	KvField,
	PickField,
	TextField,
	ToggleField,
} from "./fields";
import { useMissionScene } from "./mission-scene";
import { NumberField } from "./number-field";
import { SpawnerFields } from "./spawner-fields";

const SUPPORT_OPTIONS = [
	{ label: "Part of the wave", value: "off" },
	{ label: "Support, all wave long", value: "unlimited" },
	{ label: "Support, up to the total", value: "limited" },
] as const satisfies readonly { label: string; value: SupportMode }[];

const NOBODY = ":nobody";

type SetSquad = (patch: Partial<WaveSpawn>) => void;

/** Which other squad has to come or die before this one starts. */
function WaitFields({
	set,
	spawn,
	wave,
}: {
	set: SetSquad;
	spawn: WaveSpawn;
	wave: Wave;
}) {
	const others = wave.spawns
		.filter((other) => other.id !== spawn.id)
		.map((other) => other.name.trim());
	const names = [
		...new Set([...others, spawn.waitForAllSpawned, spawn.waitForAllDead]),
	].filter((name) => name.trim());
	if (names.length === 0) {
		return (
			<Hint>
				Give another squad of this wave a name, and this one can wait for it.
			</Hint>
		);
	}
	const options = [
		{ label: "Nobody", value: NOBODY },
		...names.map((name) => ({ label: name, value: name })),
	];
	const written = (value: string) => (value === NOBODY ? "" : value);
	return (
		<div className="grid gap-4 sm:grid-cols-2">
			<PickField
				label="Starts once all have come"
				onChange={(value) => set({ waitForAllSpawned: written(value) })}
				options={options}
				value={spawn.waitForAllSpawned || NOBODY}
			/>
			<PickField
				label="Starts once all are dead"
				onChange={(value) => set({ waitForAllDead: written(value) })}
				options={options}
				value={spawn.waitForAllDead || NOBODY}
			/>
		</div>
	);
}

export function SquadFields({
	onChange,
	spawn,
	wave,
}: {
	onChange: (spawn: WaveSpawn) => void;
	spawn: WaveSpawn;
	wave: Wave;
}) {
	const { spawnPoints } = useMissionScene();
	const set: SetSquad = (patch) => onChange({ ...spawn, ...patch });
	return (
		<div className="grid min-w-0 gap-7">
			<SpawnerFields
				allowTank
				onChange={(spawner) => set({ spawner })}
				spawner={spawn.spawner}
			/>
			<div className={FIELD_GRID}>
				<NumberField
					label="How many"
					onChange={(totalCount) => set({ totalCount })}
					range={{ min: 1 }}
					slider={{ max: 100, min: 1, step: 1 }}
					start={1}
					value={spawn.totalCount}
				/>
				<NumberField
					label="Alive at once"
					onChange={(maxActive) => set({ maxActive })}
					range={{ min: 1 }}
					slider={{ max: 22, min: 1, step: 1 }}
					start={1}
					value={spawn.maxActive}
				/>
				<NumberField
					label="Arrive together"
					onChange={(spawnCount) => set({ spawnCount })}
					range={{ min: 1 }}
					slider={{ max: 22, min: 1, step: 1 }}
					start={1}
					value={spawn.spawnCount}
				/>
				<NumberField
					hint="For the whole squad."
					label="Credits"
					onChange={(totalCurrency) => set({ totalCurrency })}
					range={{ min: 0, step: 10 }}
					slider={{ max: 1000, min: 0, step: 10 }}
					value={spawn.totalCurrency}
				/>
				<NumberField
					hint="Seconds from the start of the wave."
					label="First wait"
					onChange={(waitBeforeStarting) => set({ waitBeforeStarting })}
					slider={{ max: 120, min: 0, step: 1 }}
					value={spawn.waitBeforeStarting}
				/>
				<NumberField
					hint="Seconds."
					label="Wait between groups"
					onChange={(waitBetweenSpawns) => set({ waitBetweenSpawns })}
					slider={{ max: 60, min: 0, step: 1 }}
					value={spawn.waitBetweenSpawns}
				/>
			</div>
			<ChipField
				addLabel="Another spawn point"
				label="Where they come from"
				onChange={(where) => set({ where })}
				options={spawnPoints}
				value={spawn.where}
			/>
			<ChoiceField
				label="Counts as"
				onChange={(support) => set({ support })}
				options={SUPPORT_OPTIONS}
				value={spawn.support}
			/>
			<ToggleField
				checked={spawn.afterDeath}
				hint="Count the wait from when the last group dies, not from when it spawned."
				label="Next group waits for the last to die"
				onChange={(afterDeath) => set({ afterDeath })}
			/>
			<Fold count={spawn.extra.length} title="Name, order and other keys">
				<TextField
					hint="Other squads can wait for a squad with a name."
					label="Name"
					onChange={(name) => set({ name })}
					value={spawn.name}
				/>
				<WaitFields set={set} spawn={spawn} wave={wave} />
				<KvField
					hint="Warning sounds, outputs, RandomSpawn and rafmod's WaveSpawn keys."
					label="Other keys"
					nodes={spawn.extra}
					onChange={(extra) => set({ extra })}
				/>
			</Fold>
		</div>
	);
}

"use client";

// Support missions (#919): snipers, spies, engineers and sentry busters that
// the game sends on a cooldown across a run of waves.

import { Button } from "@hype/ui/components/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { PlusIcon } from "lucide-react";

import {
	type MissionEntry,
	newMissionEntry,
	OBJECTIVES,
	type Objective,
	withNewIds,
} from "@/lib/mvm/mission";

import {
	insertAfter,
	KvField,
	ListActions,
	ListField,
	moveItem,
	PickField,
	TextField,
} from "./fields";
import { SpawnerFields } from "./spawner-fields";

const OBJECTIVE_LABELS: Record<Objective, string> = {
	DestroySentries: "Sentry buster",
	Engineer: "Engineer",
	Sniper: "Sniper",
	Spy: "Spy",
};

const OBJECTIVE_OPTIONS = OBJECTIVES.map((value) => ({
	label: OBJECTIVE_LABELS[value],
	value,
}));

function EntryFields({
	entry,
	onChange,
}: {
	entry: MissionEntry;
	onChange: (entry: MissionEntry) => void;
}) {
	const set = (patch: Partial<MissionEntry>) =>
		onChange({ ...entry, ...patch });
	return (
		<div className="grid gap-4">
			<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
				<PickField
					label="Objective"
					onChange={(objective) => set({ objective })}
					options={OBJECTIVE_OPTIONS}
					value={entry.objective}
				/>
				<ListField
					label="Spawn points (Where)"
					onChange={(where) => set({ where })}
					placeholder="spawnbot_mission_sniper"
					value={entry.where}
				/>
				<TextField
					label="From wave"
					numeric
					onChange={(beginAtWave) => set({ beginAtWave })}
					value={entry.beginAtWave}
				/>
				<TextField
					label="For this many waves"
					numeric
					onChange={(runForWaves) => set({ runForWaves })}
					value={entry.runForWaves}
				/>
				<TextField
					label="First wait (s)"
					numeric
					onChange={(initialCooldown) => set({ initialCooldown })}
					value={entry.initialCooldown}
				/>
				<TextField
					label="Cooldown (s)"
					numeric
					onChange={(cooldownTime) => set({ cooldownTime })}
					value={entry.cooldownTime}
				/>
				<TextField
					label="How many at once"
					numeric
					onChange={(desiredCount) => set({ desiredCount })}
					value={entry.desiredCount}
				/>
			</div>
			<SpawnerFields
				allowTank={false}
				onChange={(spawner) => set({ spawner })}
				spawner={entry.spawner}
			/>
			<KvField
				label="Other keys"
				nodes={entry.extra}
				onChange={(extra) => set({ extra })}
			/>
		</div>
	);
}

export function SupportCard({
	entries,
	onChange,
}: {
	entries: MissionEntry[];
	onChange: (entries: MissionEntry[]) => void;
}) {
	return (
		<Card>
			<CardHeader>
				<CardTitle>Support missions</CardTitle>
				<CardDescription>
					Robots sent on their own timer over a run of waves, such as snipers or
					a sentry buster.
				</CardDescription>
			</CardHeader>
			<CardContent className="grid gap-3">
				{entries.map((entry, i) => {
					const label = `${OBJECTIVE_LABELS[entry.objective]} mission`;
					return (
						<div className="grid gap-3 rounded-lg border p-3" key={entry.id}>
							<div className="flex items-center justify-between gap-2">
								<span className="font-medium text-sm">{label}</span>
								<ListActions
									count={entries.length}
									index={i}
									label={label}
									onDuplicate={() =>
										onChange(insertAfter(entries, i, withNewIds(entry)))
									}
									onMove={(to) => onChange(moveItem(entries, i, to))}
									onRemove={() =>
										onChange(entries.filter((e) => e.id !== entry.id))
									}
								/>
							</div>
							<EntryFields
								entry={entry}
								onChange={(next) =>
									onChange(entries.map((e) => (e.id === entry.id ? next : e)))
								}
							/>
						</div>
					);
				})}
				<Button
					className="justify-self-start"
					onClick={() => onChange([...entries, newMissionEntry()])}
					size="sm"
					variant="outline"
				>
					<PlusIcon data-icon="inline-start" />
					Add support mission
				</Button>
			</CardContent>
		</Card>
	);
}

"use client";

// The settings of one squad of a wave (#919, #1303, #1618, #1951), a WaveSpawn
// in the .pop file. What comes has its own tabs; the Squad tab has how many,
// where, when, what it waits for and for how many credits; its name and every
// other squad setting are on Advanced.

import type { SupportMode, Wave, WaveSpawn } from "@/lib/mvm/mission";
import {
	OTHER_SPAWN_KEYS,
	settingsOf,
	withSettings,
} from "@/lib/mvm/other-spawns";
import { facesOf } from "@/lib/mvm/squad";
import { withSpawner } from "@/lib/mvm/squad-numbers";
import {
	pickedWait,
	type WaitKey,
	waitFor,
	waitPicks,
} from "@/lib/mvm/squad-waits";

import { CheckedField, CheckPlaceProvider } from "./check-notes";
import {
	ChoiceField,
	type ChoiceOption,
	FIELD_GRID,
	Hint,
	TextField,
	ToggleField,
} from "./fields";
import { useMissionScene } from "./mission-scene";
import { NumberField } from "./number-field";
import { FieldLabel } from "./options/field-label";
import { KeyFields } from "./options/key-fields";
import { SpawnField } from "./options/spawn-field";
import { RobotIcon } from "./robot-face";
import { OnTab, useSettingsTab } from "./settings-tab";
import { SpawnerFields } from "./spawner-fields";

/** The squad settings that have a place above the search. */
const OWN_KEYS: ReadonlySet<string> = new Set([
	...OTHER_SPAWN_KEYS,
	"maxactive",
	"name",
	"spawncount",
	"support",
	"totalcount",
	"totalcurrency",
	"waitbeforestarting",
	"waitbetweenspawns",
	"waitbetweenspawnsafterdeath",
	"waitforalldead",
	"waitforallspawned",
	"where",
]);

const SUPPORT_OPTIONS = [
	{
		group: "wave",
		label: "Part of the wave",
		tip: "The wave ends when they are all dead.",
		value: "off",
	},
	{
		group: "endless",
		label: "Support, no limit",
		tip: "They keep coming until the wave is won.",
		value: "unlimited",
	},
	{
		group: "count",
		label: "Support, up to the total",
		tip: "They stop after the total. The wave does not wait for them.",
		value: "limited",
	},
] as const satisfies readonly ChoiceOption<SupportMode>[];

const NOBODY = ":nobody";

/** How many of the squad's own settings on the Advanced tab are set. */
export const advancedSquad = ({ extra, name }: WaveSpawn): number =>
	(name.trim() ? 1 : 0) + settingsOf(extra).length;

type SetSquad = (patch: Partial<WaveSpawn>) => void;

/** Which other squad has to come or die before this one starts. */
function WaitFields({
	onWaveChange,
	spawn,
	wave,
}: {
	onWaveChange: (wave: Wave) => void;
	spawn: WaveSpawn;
	wave: Wave;
}) {
	const { templates } = useMissionScene();
	const picks = waitPicks(wave, spawn, templates);
	if (picks.length === 0) {
		return (
			<Hint>Add another squad to this wave, and this one can wait for it.</Hint>
		);
	}
	const options: readonly ChoiceOption<string>[] = [
		{ group: "auto", label: "Nobody", value: NOBODY },
		...picks.map(({ label, squad, value }) => {
			const [face] = squad ? facesOf(squad.spawner, templates) : [];
			return {
				group: "other",
				icon: face ? <RobotIcon face={face} size="sm" /> : undefined,
				label,
				tip: squad ? undefined : "No squad of this wave has this name.",
				value,
			};
		}),
	];
	const pick = (on: WaitKey) => (value: string) =>
		onWaveChange(
			waitFor(wave, spawn.id, on, value === NOBODY ? null : value, templates)
		);
	return (
		<>
			<ChoiceField
				group="timer"
				label="Starts once all have come"
				onChange={pick("waitForAllSpawned")}
				options={options}
				value={pickedWait(picks, spawn.waitForAllSpawned) ?? NOBODY}
			/>
			<ChoiceField
				group="death"
				label="Starts once all are dead"
				onChange={pick("waitForAllDead")}
				options={options}
				value={pickedWait(picks, spawn.waitForAllDead) ?? NOBODY}
			/>
		</>
	);
}

export function SquadFields({
	onChange,
	onWaveChange,
	spawn,
	wave,
}: {
	onChange: (spawn: WaveSpawn) => void;
	onWaveChange: (wave: Wave) => void;
	spawn: WaveSpawn;
	wave: Wave;
}) {
	const { mission } = useMissionScene();
	const tab = useSettingsTab();
	const set: SetSquad = (patch) => onChange({ ...spawn, ...patch });
	return (
		<CheckPlaceProvider value={{ spawnId: spawn.id, waveId: wave.id }}>
			<div className="grid min-w-0 gap-7">
				{/* Kept while the Squad tab is open, so a group keeps its open robot. */}
				<div className="min-w-0" hidden={tab === "squad"}>
					<SpawnerFields
						allowTank
						block="waveSpawn"
						extra={spawn.extra}
						onChange={({ extra = spawn.extra, spawner = spawn.spawner }) =>
							onChange(withSpawner({ ...spawn, extra }, spawner, mission))
						}
						spawner={spawn.spawner}
					/>
				</div>
				<OnTab tab="squad">
					<div className={FIELD_GRID}>
						<CheckedField field="totalCount">
							<NumberField
								group="count"
								label="How many"
								onChange={(totalCount) => set({ totalCount })}
								range={{ min: 1 }}
								slider={{ max: 100, min: 1, step: 1 }}
								start={1}
								value={spawn.totalCount}
							/>
						</CheckedField>
						<CheckedField field="maxActive">
							<NumberField
								group="players"
								label="Alive at once"
								onChange={(maxActive) => set({ maxActive })}
								range={{ min: 1 }}
								slider={{ max: 22, min: 1, step: 1 }}
								start={1}
								value={spawn.maxActive}
							/>
						</CheckedField>
						<CheckedField field="spawnCount">
							<NumberField
								group="spawn"
								label="Arrive together"
								onChange={(spawnCount) => set({ spawnCount })}
								range={{ min: 1 }}
								slider={{ max: 22, min: 1, step: 1 }}
								start={1}
								value={spawn.spawnCount}
							/>
						</CheckedField>
						<CheckedField field="totalCurrency">
							<NumberField
								group="money"
								hint="For the whole squad."
								label="Credits"
								onChange={(totalCurrency) => set({ totalCurrency })}
								range={{ min: 0, step: 10 }}
								slider={{ max: 1000, min: 0, step: 10 }}
								value={spawn.totalCurrency}
							/>
						</CheckedField>
						<CheckedField field="waitBeforeStarting">
							<NumberField
								group="timer"
								hint="Seconds from the start of the wave."
								label="First wait"
								onChange={(waitBeforeStarting) => set({ waitBeforeStarting })}
								slider={{ max: 120, min: 0, step: 1 }}
								value={spawn.waitBeforeStarting}
							/>
						</CheckedField>
						<CheckedField field="waitBetweenSpawns">
							<NumberField
								group="timer"
								hint="Seconds."
								label="Wait between groups"
								onChange={(waitBetweenSpawns) => set({ waitBetweenSpawns })}
								slider={{ max: 60, min: 0, step: 1 }}
								value={spawn.waitBetweenSpawns}
							/>
						</CheckedField>
					</div>
					<CheckedField field="where">
						<SpawnField
							onChange={(where) => set({ where })}
							value={spawn.where}
						/>
					</CheckedField>
					<ChoiceField
						group="wave"
						label="Counts as"
						onChange={(support) => set({ support })}
						options={SUPPORT_OPTIONS}
						value={spawn.support}
					/>
					<div className={FIELD_GRID}>
						<WaitFields onWaveChange={onWaveChange} spawn={spawn} wave={wave} />
					</div>
					<ToggleField
						checked={spawn.afterDeath}
						group="death"
						hint="Count the wait from when the last group dies, not from when it spawned."
						label="Next group waits for the last to die"
						onChange={(afterDeath) => set({ afterDeath })}
					/>
				</OnTab>
				<OnTab tab="advanced">
					<div className={FIELD_GRID}>
						<TextField
							group="name"
							hint="Other squads wait for it by this name. It gets one by itself once you pick it there."
							label="Squad name"
							onChange={(name) => set({ name })}
							value={spawn.name}
						/>
					</div>
					<section className="grid gap-2">
						<FieldLabel
							group="other"
							hint="Warning sounds, map events and everything else a squad can have."
							label="More squad settings"
						/>
						<KeyFields
							block="waveSpawn"
							nodes={settingsOf(spawn.extra)}
							onChange={(settings) =>
								set({ extra: withSettings(spawn.extra, settings) })
							}
							own={OWN_KEYS}
						/>
					</section>
				</OnTab>
			</div>
		</CheckPlaceProvider>
	);
}

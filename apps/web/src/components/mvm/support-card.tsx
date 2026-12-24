"use client";

// Support missions (#919, #1303): snipers, spies, engineers and sentry busters
// that the game sends on a cooldown across a run of waves.

import { Button } from "@hype/ui/components/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { cn } from "@hype/ui/lib/utils";
import { ChevronDownIcon } from "lucide-react";
import { useState } from "react";

import { placeEntry } from "@/lib/mvm/map-spots";
import {
	type Bot,
	type MissionEntry,
	newMissionEntry,
	OBJECTIVES,
	type Objective,
	withNewIds,
} from "@/lib/mvm/mission";
import {
	OTHER_SPAWN_KEYS,
	settingsOf,
	withSettings,
} from "@/lib/mvm/other-spawns";
import { insertAfter } from "@/lib/mvm/reorder";
import { classBot, templateBot } from "@/lib/mvm/robot-picks";
import type { RobotFace } from "@/lib/mvm/robots";
import { facesOf } from "@/lib/mvm/squad";

import {
	CheckedField,
	CheckNotes,
	CheckPlaceProvider,
	looseChecks,
} from "./check-notes";
import { ChoiceField, FIELD_GRID } from "./fields";
import { Grip, ListActions } from "./list-actions";
import { useMissionScene } from "./mission-scene";
import { NumberField } from "./number-field";
import { FieldLabel } from "./options/field-label";
import { KeyFields } from "./options/key-fields";
import { SpawnField } from "./options/spawn-field";
import { RobotIcon } from "./robot-face";
import { SortList, type SortTools } from "./sort-list";
import { SpawnerFields } from "./spawner-fields";

/** The support settings that have a place above the search. */
const OWN_KEYS: ReadonlySet<string> = new Set([
	...OTHER_SPAWN_KEYS,
	"beginatwave",
	"cooldowntime",
	"desiredcount",
	"initialcooldown",
	"objective",
	"runforthismanywaves",
	"where",
]);

interface Kind {
	look: RobotFace["look"];
	name: string;
	robot: () => Bot;
	where: string;
}

const KINDS: Readonly<Record<Objective, Kind>> = {
	DestroySentries: {
		look: "buster",
		name: "Sentry buster",
		robot: () => templateBot("T_TFBot_SentryBuster"),
		where: "spawnbot_mission_sentrybuster",
	},
	Engineer: {
		look: "engineer",
		name: "Engineer",
		robot: () => classBot("Engineer"),
		where: "spawnbot",
	},
	Sniper: {
		look: "sniper",
		name: "Sniper",
		robot: () => classBot("Sniper"),
		where: "spawnbot_mission_sniper",
	},
	Spy: {
		look: "spy",
		name: "Spy",
		robot: () => classBot("Spy"),
		where: "spawnbot_mission_spy",
	},
};

const OBJECTIVE_OPTIONS = OBJECTIVES.map((value) => ({
	icon: (
		<RobotIcon face={{ giant: false, look: KINDS[value].look }} size="sm" />
	),
	label: KINDS[value].name,
	value,
}));

/** A new support mission, from the places this map has for it. */
function newEntry(objective: Objective, map: string): MissionEntry {
	const { robot, where } = KINDS[objective];
	const entry = {
		...newMissionEntry(),
		objective,
		spawner: robot(),
		where: [where],
	};
	return placeEntry(entry, map);
}

/** "Waves 2 to 4" for the folded line. */
function wavesLine({ beginAtWave, runForWaves }: MissionEntry): string {
	const first = Number(beginAtWave || 1);
	const last = first + Number(runForWaves || 1) - 1;
	if (!(Number.isFinite(first) && Number.isFinite(last))) {
		return "";
	}
	return last > first ? `Waves ${first} to ${last}` : `Wave ${first}`;
}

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
		<div className="grid min-w-0 gap-7 px-2 pt-2 pb-3">
			<ChoiceField
				group="tasks"
				label="What it does"
				onChange={(objective) => set({ objective })}
				options={OBJECTIVE_OPTIONS}
				value={entry.objective}
			/>
			<CheckedField field="spawner">
				<SpawnerFields
					allowTank={false}
					block="mission"
					extra={entry.extra}
					onChange={set}
					spawner={entry.spawner}
				/>
			</CheckedField>
			<div className={FIELD_GRID}>
				<NumberField
					group="wave"
					label="From wave"
					onChange={(beginAtWave) => set({ beginAtWave })}
					range={{ min: 1 }}
					start={1}
					value={entry.beginAtWave}
				/>
				<NumberField
					group="wave"
					label="For this many waves"
					onChange={(runForWaves) => set({ runForWaves })}
					range={{ min: 1 }}
					start={1}
					value={entry.runForWaves}
				/>
				<NumberField
					group="players"
					label="How many at once"
					onChange={(desiredCount) => set({ desiredCount })}
					range={{ min: 1 }}
					start={1}
					value={entry.desiredCount}
				/>
				<NumberField
					group="timer"
					hint="Seconds from the start of the wave."
					label="First wait"
					onChange={(initialCooldown) => set({ initialCooldown })}
					slider={{ max: 120, min: 0, step: 1 }}
					value={entry.initialCooldown}
				/>
				<NumberField
					group="timer"
					hint="Seconds."
					label="Wait before the next"
					onChange={(cooldownTime) => set({ cooldownTime })}
					slider={{ max: 120, min: 0, step: 1 }}
					value={entry.cooldownTime}
				/>
			</div>
			<SpawnField onChange={(where) => set({ where })} value={entry.where} />
			<section className="grid gap-2">
				<FieldLabel group="other" label="More settings" />
				<KeyFields
					block="mission"
					nodes={settingsOf(entry.extra)}
					onChange={(settings) =>
						set({ extra: withSettings(entry.extra, settings) })
					}
					own={OWN_KEYS}
				/>
			</section>
		</div>
	);
}

function EntryCard({
	count,
	entry,
	onChange,
	onDuplicate,
	onOpenChange,
	onRemove,
	open,
	tools,
}: {
	count: number;
	entry: MissionEntry;
	onChange: (entry: MissionEntry) => void;
	onDuplicate: () => void;
	onOpenChange: (open: boolean) => void;
	onRemove: () => void;
	open: boolean;
	tools: SortTools;
}) {
	const { checks, templates } = useMissionScene();
	const { look, name } = KINDS[entry.objective];
	const [face = { giant: false, look }] = facesOf(entry.spawner, templates);
	const own = checks.filter((check) => check.entryId === entry.id);
	const actions = (
		<ListActions
			count={count}
			index={tools.index}
			label={name}
			onDuplicate={onDuplicate}
			onMove={tools.onMove}
			onRemove={onRemove}
		/>
	);
	return (
		<div
			className="grid min-w-0 gap-2 rounded-xl bg-muted/50 p-2"
			data-support-card=""
		>
			<div className="flex min-w-0 items-center gap-1">
				<Grip
					at={tools.index}
					count={count}
					label={name}
					onMove={tools.onMove}
					onPointerDown={tools.onGrab}
				/>
				<button
					aria-expanded={open}
					className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg p-1 text-left text-sm transition-colors hover:bg-tint focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
					onClick={() => onOpenChange(!open)}
					type="button"
				>
					<RobotIcon face={face} />
					<span className="grid min-w-0 flex-1 gap-0.5">
						<span className="truncate font-semibold">{name}</span>
						<span className="text-muted-foreground text-xs tabular-nums">
							{wavesLine(entry)}
						</span>
					</span>
					<ChevronDownIcon
						className={cn(
							"size-4 shrink-0 text-muted-foreground transition-transform",
							open && "rotate-180"
						)}
					/>
				</button>
				<div className="@max-md:hidden">{actions}</div>
			</div>
			<CheckNotes checks={open ? looseChecks(own) : own} />
			{open ? (
				<>
					<div className="@md:hidden">{actions}</div>
					<CheckPlaceProvider value={{ entryId: entry.id }}>
						<EntryFields entry={entry} onChange={onChange} />
					</CheckPlaceProvider>
				</>
			) : null}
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
	const { mission } = useMissionScene();
	const [openId, setOpenId] = useState<string | null>(null);
	return (
		<Card className="overflow-clip">
			<CardHeader>
				<CardTitle>Support missions</CardTitle>
				<CardDescription>
					Robots sent on their own timer over a run of waves, such as snipers or
					a sentry buster.
				</CardDescription>
			</CardHeader>
			<CardContent className="grid min-w-0 gap-3">
				<SortList
					card={(entry, tools) => (
						<EntryCard
							count={entries.length}
							entry={entry}
							onChange={(next) =>
								onChange(
									entries.map((other) => (other.id === entry.id ? next : other))
								)
							}
							onDuplicate={() =>
								onChange(insertAfter(entries, tools.index, withNewIds(entry)))
							}
							onOpenChange={(open) => setOpenId(open ? entry.id : null)}
							onRemove={() =>
								onChange(entries.filter((other) => other.id !== entry.id))
							}
							open={openId === entry.id}
							tools={tools}
						/>
					)}
					items={entries}
					kind="entry"
					onOrder={onChange}
					what="Support mission"
				/>
				<div className="flex flex-wrap gap-1.5">
					{OBJECTIVES.map((objective) => {
						const { look, name } = KINDS[objective];
						return (
							<Button
								className="h-11"
								key={objective}
								onClick={() => {
									const entry = newEntry(objective, mission.map);
									onChange([...entries, entry]);
									setOpenId(entry.id);
								}}
								variant="outline"
							>
								<RobotIcon face={{ giant: false, look }} size="sm" />
								Add {name.toLowerCase()}
							</Button>
						);
					})}
				</div>
			</CardContent>
		</Card>
	);
}

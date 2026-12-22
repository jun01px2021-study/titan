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

import {
	type Bot,
	type MissionEntry,
	newMissionEntry,
	OBJECTIVES,
	type Objective,
	withNewIds,
} from "@/lib/mvm/mission";
import { insertAfter } from "@/lib/mvm/reorder";
import { classBot, templateBot } from "@/lib/mvm/robot-picks";
import type { RobotFace } from "@/lib/mvm/robots";
import { facesOf } from "@/lib/mvm/squad";

import { CheckNotes } from "./check-notes";
import { ChipField } from "./chip-field";
import { ChoiceField, FIELD_GRID, Fold, KvField } from "./fields";
import { Grip, ListActions } from "./list-actions";
import { useMissionScene } from "./mission-scene";
import { NumberField } from "./number-field";
import { RobotIcon } from "./robot-face";
import { SortList, type SortTools } from "./sort-list";
import { SpawnerFields } from "./spawner-fields";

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
	label: KINDS[value].name,
	value,
}));

function newEntry(objective: Objective): MissionEntry {
	const { robot, where } = KINDS[objective];
	return {
		...newMissionEntry(),
		objective,
		spawner: robot(),
		where: [where],
	};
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
	const { spawnPoints } = useMissionScene();
	const set = (patch: Partial<MissionEntry>) =>
		onChange({ ...entry, ...patch });
	return (
		<div className="grid min-w-0 gap-7 px-2 pt-2 pb-3">
			<ChoiceField
				label="What it does"
				onChange={(objective) => set({ objective })}
				options={OBJECTIVE_OPTIONS}
				value={entry.objective}
			/>
			<SpawnerFields
				allowTank={false}
				onChange={(spawner) => set({ spawner })}
				spawner={entry.spawner}
			/>
			<div className={FIELD_GRID}>
				<NumberField
					label="From wave"
					onChange={(beginAtWave) => set({ beginAtWave })}
					range={{ min: 1 }}
					start={1}
					value={entry.beginAtWave}
				/>
				<NumberField
					label="For this many waves"
					onChange={(runForWaves) => set({ runForWaves })}
					range={{ min: 1 }}
					start={1}
					value={entry.runForWaves}
				/>
				<NumberField
					label="How many at once"
					onChange={(desiredCount) => set({ desiredCount })}
					range={{ min: 1 }}
					start={1}
					value={entry.desiredCount}
				/>
				<NumberField
					hint="Seconds from the start of the wave."
					label="First wait"
					onChange={(initialCooldown) => set({ initialCooldown })}
					slider={{ max: 120, min: 0, step: 1 }}
					value={entry.initialCooldown}
				/>
				<NumberField
					hint="Seconds."
					label="Wait before the next"
					onChange={(cooldownTime) => set({ cooldownTime })}
					slider={{ max: 120, min: 0, step: 1 }}
					value={entry.cooldownTime}
				/>
			</div>
			<ChipField
				addLabel="Another spawn point"
				label="Where they come from"
				onChange={(where) => set({ where })}
				options={spawnPoints}
				value={entry.where}
			/>
			<Fold count={entry.extra.length} title="Other keys">
				<KvField
					label="Other keys"
					nodes={entry.extra}
					onChange={(extra) => set({ extra })}
				/>
			</Fold>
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
				<div className="max-sm:hidden">{actions}</div>
			</div>
			<CheckNotes checks={checks.filter((c) => c.entryId === entry.id)} />
			{open ? (
				<>
					<div className="sm:hidden">{actions}</div>
					<EntryFields entry={entry} onChange={onChange} />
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
	const [openId, setOpenId] = useState<string | null>(null);
	return (
		<Card>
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
									const entry = newEntry(objective);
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

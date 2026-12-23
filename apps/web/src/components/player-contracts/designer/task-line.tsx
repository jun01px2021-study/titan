"use client";

// One task as a sentence: "Get [50] [kills] as [Soldier] with [any weapon] by
// [any kill] on [any team] in [any map] playing [any gamemode] on [any
// server]". Each bracketed word is a picker; every target but the team takes
// any, a group or a list of picks (#1003). The goal's limits show right
// under it, never as an error after sending.
import {
	PLAYER_CONTRACT_LIMITS as L,
	PLAYER_CONTRACT_CLASSES,
	PLAYER_CONTRACT_LAW,
	type PlayerContractClass,
	type PlayerContractLawCode,
	type PlayerContractTeam,
} from "@hype/contracts/player-contract-rules";
import {
	killTypeOf,
	mapTypeOf,
	PLAYER_CONTRACT_KILL_TYPE_IDS,
	PLAYER_CONTRACT_MAP_TYPE_IDS,
	PLAYER_CONTRACT_WEAPON_GROUP_IDS,
	PLAYER_CONTRACT_WEAPON_IDS,
	playerContractTakesKillTypes,
	PLAYER_CONTRACT_TARGET_LIMITS as T,
	weaponGroupOf,
	weaponOf,
} from "@hype/contracts/player-contract-targets";
import type { PlayerContractOptions } from "@hype/contracts/player-contracts";
import { Button } from "@hype/ui/components/button";
import { OptionSelect } from "@hype/ui/components/option-select";
import { PlainInput } from "@hype/ui/components/plain-input";
import { cn } from "@hype/ui/lib/utils";
import { XIcon } from "lucide-react";
import type { ReactNode } from "react";

import {
	fitTargets,
	type GoalLimit,
	goalLimits,
	goalProblem,
	type TaskDraft,
} from "./draft";
import { PICKER, type PickOption, TargetPicker } from "./target-picker";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const CLASS_SHORTCUTS = [
	{ label: "Offense", values: ["scout", "soldier", "pyro"] },
	{ label: "Defense", values: ["demoman", "heavy", "engineer"] },
	{ label: "Support", values: ["medic", "sniper", "spy"] },
];

const Word = ({ children }: { children: ReactNode }) => (
	<span className="text-muted-foreground">{children}</span>
);

interface Target {
	classes?: readonly string[];
	label: string;
}

/** Options of ids with a label, keeping those the task's classes can use. */
function picks(
	ids: readonly string[],
	of: (id: string) => Target | undefined,
	classes: readonly string[]
): PickOption[] {
	return ids.flatMap((id) => {
		const t = of(id);
		const usable =
			classes.length === 0 ||
			!t?.classes ||
			t.classes.some((c) => classes.includes(c));
		return t && usable ? [{ label: t.label, value: id }] : [];
	});
}

const names = (list: readonly string[]): PickOption[] =>
	list.map((v) => ({ label: v, value: v }));

export function TaskLine({
	index,
	modules,
	numbered = true,
	onChange,
	onRemove,
	options,
	runLimitHours,
	task,
}: {
	index: number;
	modules: PlayerContractOptions["modules"];
	/** False for a contract that only ever has one task (a daily one). */
	numbered?: boolean;
	onChange: (task: TaskDraft) => void;
	onRemove: (() => void) | null;
	options: Pick<PlayerContractOptions, "gamemodes" | "maps" | "servers">;
	/** The hours a player gets, or the goal range of a contract without them. */
	runLimitHours: GoalLimit;
	task: TaskDraft;
}) {
	const n = index + 1;
	const limits = goalLimits(task, runLimitHours);
	const problem = goalProblem(task, runLimitHours);
	const set = (patch: Partial<TaskDraft>) =>
		onChange(fitTargets({ ...task, ...patch }));
	// Only pairs a server can count: the gamemodes limit the objectives and
	// the objective limits the gamemodes.
	const objectives = modules.filter((m) =>
		task.gamemodes.every((g) => m.gamemodes.includes(g))
	);
	const gamemodes =
		modules.find((m) => m.code === task.code)?.gamemodes ?? options.gamemodes;
	return (
		<div className="rounded-lg bg-muted/50 p-3">
			<div className="flex items-start gap-2">
				{numbered ? (
					<span className="pt-1.5 font-semibold text-muted-foreground text-sm">
						{n}.
					</span>
				) : null}
				<div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-2 text-sm leading-8">
					<Word>Get</Word>
					<PlainInput
						aria-describedby={`goal-hint-${index}`}
						aria-invalid={problem !== null}
						aria-label={`Task ${n} goal`}
						className={cn(
							PICKER,
							"w-24 text-right",
							problem && "bg-warning/15 text-warning"
						)}
						inputMode="numeric"
						onChange={(e) => set({ goal: e.target.value.replace(/\D/g, "") })}
						value={task.goal}
					/>
					<OptionSelect
						aria-label={`Task ${n} objective`}
						className={cn(PICKER, "max-w-48")}
						onValueChange={(code) => {
							const next = code as PlayerContractLawCode;
							const prev = PLAYER_CONTRACT_LAW[task.code].class;
							const now = PLAYER_CONTRACT_LAW[next].class;
							const goal = String(
								goalLimits({ ...task, code: next }, runLimitHours).min
							);
							set(prev === now ? { code: next } : { code: next, goal });
						}}
						options={objectives.map((m) => ({
							label: m.label.toLowerCase(),
							value: m.code,
						}))}
						value={task.code}
					/>
					<Word>as</Word>
					<TargetPicker
						anyLabel="any class"
						label={`Task ${n} classes`}
						onClear={() => set({ classes: [] })}
						sections={[
							{
								max: PLAYER_CONTRACT_CLASSES.length,
								onChange: (v) => set({ classes: v as PlayerContractClass[] }),
								options: PLAYER_CONTRACT_CLASSES.map((c) => ({
									label: cap(c),
									value: c,
								})),
								title: "Classes",
								values: task.classes,
							},
						]}
						shortcuts={CLASS_SHORTCUTS}
					/>
					<Word>with</Word>
					<TargetPicker
						anyLabel="any weapon"
						label={`Task ${n} weapons`}
						onClear={() => set({ weaponGroups: [], weapons: [] })}
						sections={[
							{
								max: T.weaponGroups,
								onChange: (v) => set({ weaponGroups: v }),
								options: picks(
									PLAYER_CONTRACT_WEAPON_GROUP_IDS,
									weaponGroupOf,
									task.classes
								),
								title: "Weapon groups",
								values: task.weaponGroups,
							},
							{
								max: T.weapons,
								onChange: (v) => set({ weapons: v }),
								options: picks(
									PLAYER_CONTRACT_WEAPON_IDS,
									weaponOf,
									task.classes
								),
								title: "Weapons",
								values: task.weapons,
							},
						]}
					/>
					{playerContractTakesKillTypes(task.code) ? (
						<>
							<Word>by</Word>
							<TargetPicker
								anyLabel="any kill"
								label={`Task ${n} kill types`}
								onClear={() => set({ killTypes: [] })}
								sections={[
									{
										max: T.killTypes,
										onChange: (v) => set({ killTypes: v }),
										options: picks(
											PLAYER_CONTRACT_KILL_TYPE_IDS,
											killTypeOf,
											task.classes
										),
										title: "Kill types",
										values: task.killTypes,
									},
								]}
							/>
						</>
					) : null}
					<Word>on</Word>
					<OptionSelect
						aria-label={`Task ${n} team`}
						className={cn(PICKER, "max-w-48")}
						onValueChange={(v) => set({ team: v as PlayerContractTeam | "" })}
						options={[
							{ label: "any team", value: "" },
							{ label: "RED", value: "red" },
							{ label: "BLU", value: "blue" },
						]}
						value={task.team}
					/>
					<Word>in</Word>
					<TargetPicker
						anyLabel="any map"
						label={`Task ${n} maps`}
						onClear={() => set({ maps: [], mapTypes: [] })}
						sections={[
							{
								max: T.mapTypes,
								onChange: (v) => set({ mapTypes: v }),
								options: picks(PLAYER_CONTRACT_MAP_TYPE_IDS, mapTypeOf, []),
								title: "Map types",
								values: task.mapTypes,
							},
							{
								max: L.filterMaxMaps,
								onChange: (v) => set({ maps: v }),
								options: names(options.maps),
								title: "Maps",
								values: task.maps,
							},
						]}
					/>
					{options.gamemodes.length > 0 ? (
						<>
							<Word>playing</Word>
							<TargetPicker
								anyLabel="any gamemode"
								label={`Task ${n} gamemodes`}
								onClear={() => set({ gamemodes: [] })}
								sections={[
									{
										max: L.filterMaxGamemodes,
										onChange: (v) => set({ gamemodes: v }),
										options: names(gamemodes),
										title: "Gamemodes",
										values: task.gamemodes,
									},
								]}
							/>
						</>
					) : null}
					{options.servers.length > 0 ? (
						<>
							<Word>on</Word>
							<TargetPicker
								anyLabel="any server"
								label={`Task ${n} servers`}
								onClear={() => set({ servers: [] })}
								sections={[
									{
										max: T.servers,
										onChange: (v) => set({ servers: v }),
										options: options.servers.map((s) => ({
											label: s.name,
											value: s.id,
										})),
										title: "Servers",
										values: task.servers,
									},
								]}
							/>
						</>
					) : null}
				</div>
				{onRemove ? (
					<Button
						aria-label={`Remove task ${n}`}
						onClick={onRemove}
						size="icon-sm"
						variant="ghost"
					>
						<XIcon />
					</Button>
				) : null}
			</div>
			<p
				className={cn(
					"mt-1 pl-6 text-xs",
					problem ? "text-warning" : "text-muted-foreground"
				)}
				id={`goal-hint-${index}`}
			>
				{problem ? `${problem}. ` : ""}Goal: {limits.hint}.
				{task.gamemodes.length > 0
					? " The list has the objectives those gamemodes can count."
					: ""}
			</p>
		</div>
	);
}

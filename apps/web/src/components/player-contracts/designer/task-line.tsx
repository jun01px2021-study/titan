"use client";

// One task as a sentence: "Get [50] [kills] [at any pace] as [Soldier] with
// [any weapon] by [any kill] on [any team] in [any map] playing [any gamemode]
// on [any server]", or with a pace "Get [5] [kills] [in one life], [10] times,
// as ...". Each bracketed word is a picker; every target but the team takes
// any, a group or a list of picks (#1003). From the second task on it starts
// with "[At any time]" or "[After task 1]". The goal's limits show right
// under it, never as an error after sending.
import {
	PLAYER_CONTRACT_LIMITS as L,
	PLAYER_CONTRACT_CLASSES,
	PLAYER_CONTRACT_LAW,
	PLAYER_CONTRACT_PACE_IDS,
	PLAYER_CONTRACT_PACES,
	type PlayerContractClass,
	type PlayerContractLawCode,
	type PlayerContractPaceId,
	type PlayerContractTeam,
	playerContractTakesPace,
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
	paceProblem,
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

/** What a new pace asks for: "5 kills in one life". */
const START_COUNT = 5;

const PACES = [
	{ label: "at any pace", value: "" },
	...PLAYER_CONTRACT_PACE_IDS.map((id) => ({
		label: PLAYER_CONTRACT_PACES[id].label,
		value: id,
	})),
];

function NumberInput({
	hintId,
	label,
	onChange,
	problem,
	value,
}: {
	hintId: string;
	label: string;
	onChange: (value: string) => void;
	problem: boolean;
	value: string;
}) {
	return (
		<PlainInput
			aria-describedby={hintId}
			aria-invalid={problem}
			aria-label={label}
			className={cn(
				PICKER,
				"w-24 text-right",
				problem && "bg-warning/15 text-warning"
			)}
			inputMode="numeric"
			onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
			value={value}
		/>
	);
}

const names = (list: readonly string[]): PickOption[] =>
	list.map((v) => ({ label: v, value: v }));

/** "Get", or from the second task on "[At any time] get". */
function Start({
	after,
	canWait,
	index,
	onChange,
}: {
	after: boolean;
	canWait: boolean;
	index: number;
	onChange: (after: boolean) => void;
}) {
	if (!canWait) {
		return <Word>Get</Word>;
	}
	return (
		<>
			<OptionSelect
				aria-label={`Task ${index + 1} order`}
				className={cn(PICKER, "max-w-48")}
				onValueChange={(v) => onChange(v === "after")}
				options={[
					{ label: "At any time", value: "" },
					{ label: `After task ${index}`, value: "after" },
				]}
				value={after ? "after" : ""}
			/>
			<Word>get</Word>
		</>
	);
}

export function TaskLine({
	canWait = false,
	index,
	modules,
	numbered = true,
	onChange,
	onRemove,
	options,
	paces = true,
	runLimitHours,
	task,
}: {
	/** True where a task can wait for the one before it. */
	canWait?: boolean;
	index: number;
	modules: PlayerContractOptions["modules"];
	/** False for a contract that only ever has one task (a daily one). */
	numbered?: boolean;
	onChange: (task: TaskDraft) => void;
	onRemove: (() => void) | null;
	options: Pick<PlayerContractOptions, "gamemodes" | "maps" | "servers">;
	/** False where a task cannot ask for "in one life" or "within a time". */
	paces?: boolean;
	/** The hours a player gets, or the goal range of a contract without them. */
	runLimitHours: GoalLimit;
	task: TaskDraft;
}) {
	const n = index + 1;
	const limits = goalLimits(task, runLimitHours);
	const problem = goalProblem(task, runLimitHours);
	const wrongPace = paceProblem(task) !== null;
	const { pace } = task;
	const hintId = `goal-hint-${index}`;
	const set = (patch: Partial<TaskDraft>) =>
		onChange(fitTargets({ ...task, ...patch }));
	// The goal means something else with a pace (times, not kills), so it starts
	// again at its smallest when one is picked or taken off.
	const setPace = (within: PlayerContractPaceId | "") => {
		if (within === "") {
			const free = { ...task, pace: null };
			set({
				goal: String(goalLimits(free, runLimitHours).min),
				pace: null,
			});
			return;
		}
		const typed = Number(pace ? pace.count : START_COUNT);
		const next = {
			count: String(Math.min(typed, PLAYER_CONTRACT_PACES[within].max)),
			within,
		};
		set({
			goal: pace
				? task.goal
				: String(goalLimits({ ...task, pace: next }, runLimitHours).min),
			pace: next,
		});
	};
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
					<Start
						after={task.after}
						canWait={canWait}
						index={index}
						onChange={(after) => set({ after })}
					/>
					{pace ? (
						<NumberInput
							hintId={hintId}
							label={`Task ${n} number ${PLAYER_CONTRACT_PACES[pace.within].label}`}
							onChange={(count) => set({ pace: { ...pace, count } })}
							problem={wrongPace}
							value={pace.count}
						/>
					) : (
						<NumberInput
							hintId={hintId}
							label={`Task ${n} goal`}
							onChange={(goal) => set({ goal })}
							problem={problem !== null}
							value={task.goal}
						/>
					)}
					<OptionSelect
						aria-label={`Task ${n} objective`}
						className={cn(PICKER, "max-w-48")}
						onValueChange={(code) => {
							const next = code as PlayerContractLawCode;
							const prev = PLAYER_CONTRACT_LAW[task.code].class;
							const now = PLAYER_CONTRACT_LAW[next].class;
							const goal = String(
								goalLimits({ ...task, code: next, pace: null }, runLimitHours)
									.min
							);
							set(prev === now ? { code: next } : { code: next, goal });
						}}
						options={objectives.map((m) => ({
							label: m.label.toLowerCase(),
							value: m.code,
						}))}
						value={task.code}
					/>
					{paces && playerContractTakesPace(task.code) ? (
						<OptionSelect
							aria-label={`Task ${n} pace`}
							className={cn(PICKER, "max-w-48")}
							onValueChange={(v) => setPace(v as PlayerContractPaceId | "")}
							options={PACES}
							value={pace?.within ?? ""}
						/>
					) : null}
					{pace ? (
						<>
							<NumberInput
								hintId={hintId}
								label={`Task ${n} times`}
								onChange={(goal) => set({ goal })}
								problem={problem !== null && !wrongPace}
								value={task.goal}
							/>
							<Word>times</Word>
						</>
					) : null}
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
				id={hintId}
			>
				{problem ? `${problem}. ` : ""}
				{pace ? "Times" : "Goal"}: {limits.hint}.
				{pace && PLAYER_CONTRACT_PACES[pace.within].seconds > 0
					? " The clock starts with the first one."
					: ""}
				{task.gamemodes.length > 0
					? " The list has the objectives those gamemodes can count."
					: ""}
			</p>
		</div>
	);
}

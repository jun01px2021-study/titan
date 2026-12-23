"use client";

// The ready-made robots, squads, tanks and waves to pick from (#1618), with a
// search and filters that stay as they were set.

import { Button } from "@hype/ui/components/button";
import { OptionSelect } from "@hype/ui/components/option-select";
import { cn } from "@hype/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { SearchPill } from "@/components/chat/search-pill";
import { useStoredValue } from "@/hooks/use-stored-value";
import { hasTankPath } from "@/lib/mvm/map-spots";
import type { Wave, WaveSpawn } from "@/lib/mvm/mission";
import { DIFFICULTY_NAMES } from "@/lib/mvm/presets/catalog";
import {
	findReady,
	LEVELS,
	type Level,
	type ReadyQuery,
} from "@/lib/mvm/presets/ready";
import {
	PART_KINDS,
	PART_NAMES,
	type PartKind,
	READY_PARTS,
	type ReadyPart,
} from "@/lib/mvm/presets/ready-parts";
import { type ReadyWave, wavesFor } from "@/lib/mvm/presets/ready-waves";
import { facesOf, tallyFaces } from "@/lib/mvm/squad";
import { clock, waveTimeline } from "@/lib/mvm/wave-timeline";

import { PRESET_CARD, PRESET_CARDS } from "./preset-missions";
import { PresetTile, Section } from "./preset-tile";
import { FaceTally } from "./robot-face";

const KEY = "titan:mission-maker";
const MAX_FACES = 8;
const PICK = "pointer-coarse:h-11! w-full max-sm:h-11!";

const LEVEL_OPTIONS: readonly { label: string; value: Level | "all" }[] = [
	{ label: "Any difficulty", value: "all" },
	...LEVELS.map((value) => ({ label: DIFFICULTY_NAMES[value], value })),
];
const KIND_OPTIONS: readonly { label: string; value: PartKind | "all" }[] = [
	{ label: "Everything", value: "all" },
	...PART_KINDS.map((value) => ({ label: PART_NAMES[value], value })),
];

/** One pick of a list, kept for the next visit; "all" is not kept. */
function useStoredPick<T extends string>(name: string, values: readonly T[]) {
	const [stored, setStored] = useStoredValue(`${KEY}:${name}`);
	const value: T | "all" = values.find((entry) => entry === stored) ?? "all";
	const set = (next: T | "all") => setStored(next === "all" ? null : next);
	return [value, set] as const;
}

/** The search and difficulty; the search starts empty every time. */
function useReadyQuery() {
	const [search, setSearch] = useState("");
	const [level, setLevel] = useStoredPick("ready-difficulty", LEVELS);
	const query: ReadyQuery = { level, search };
	const clear = () => {
		setSearch("");
		setLevel("all");
	};
	return { clear, query, setLevel, setSearch };
}

function ReadyFilters({
	children,
	label,
	search: { query, setLevel, setSearch },
}: {
	/** Another filter, beside the difficulty. */
	children?: ReactNode;
	label: string;
	search: ReturnType<typeof useReadyQuery>;
}) {
	return (
		<div className="grid grid-cols-2 gap-2">
			<SearchPill
				className={cn("max-sm:h-11", children ? "col-span-2" : null)}
				label={label}
				onChange={setSearch}
				value={query.search}
			/>
			{children}
			<OptionSelect
				aria-label="Difficulty"
				className={PICK}
				onValueChange={setLevel}
				options={LEVEL_OPTIONS}
				value={query.level}
			/>
		</div>
	);
}

function NothingFound({ onClear }: { onClear: () => void }) {
	return (
		<div className="grid justify-items-start gap-2">
			<p className="text-muted-foreground text-sm">Nothing matches.</p>
			<Button onClick={onClear} size="sm" variant="secondary">
				Clear filters
			</Button>
		</div>
	);
}

function NoTanks({ what }: { what: string }) {
	return (
		<p className="text-muted-foreground text-sm">
			This map has no path for tanks, so {what} left out.
		</p>
	);
}

const partNote = ({ level, spawn }: ReadyPart): string =>
	spawn.support === "unlimited"
		? DIFFICULTY_NAMES[level]
		: `× ${spawn.totalCount} · ${DIFFICULTY_NAMES[level]}`;

/** Robots, squads and tanks to add to a wave. */
export function ReadyParts({
	map,
	onPick,
}: {
	map: string;
	onPick: (spawn: WaveSpawn) => void;
}) {
	const search = useReadyQuery();
	const [kind, setKind] = useStoredPick("ready-kind", PART_KINDS);
	const tanks = hasTankPath(map);
	const found = findReady(READY_PARTS, search.query).filter(
		(part) =>
			(tanks || part.kind !== "tank") && (kind === "all" || part.kind === kind)
	);
	return (
		<div className="grid gap-5" data-ready-parts="">
			<ReadyFilters label="Search ready-made" search={search}>
				<OptionSelect
					aria-label="Kind"
					className={PICK}
					onValueChange={setKind}
					options={KIND_OPTIONS}
					value={kind}
				/>
			</ReadyFilters>
			{tanks ? null : <NoTanks what="tanks are" />}
			{PART_KINDS.map((each) => {
				const parts = found.filter((part) => part.kind === each);
				return parts.length > 0 ? (
					<Section key={each} title={PART_NAMES[each]}>
						{parts.map((part) => (
							<PresetTile
								faces={facesOf(part.spawn.spawner)}
								key={part.id}
								label={part.title}
								note={partNote(part)}
								onPick={() => onPick(part.spawn)}
							/>
						))}
					</Section>
				) : null;
			})}
			{found.length === 0 ? (
				<NothingFound
					onClear={() => {
						search.clear();
						setKind("all");
					}}
				/>
			) : null}
		</div>
	);
}

function ReadyWaveCard({
	onPick,
	ready: { level, text, title, wave },
}: {
	onPick: () => void;
	ready: ReadyWave;
}) {
	const { credits, length } = waveTimeline(wave);
	return (
		<button
			className={cn(PRESET_CARD, "flex flex-col gap-2 p-3")}
			onClick={onPick}
			type="button"
		>
			<span className="grid gap-0.5">
				<span className="font-semibold">{title}</span>
				<span className="text-muted-foreground text-xs">{text}</span>
			</span>
			<span className="flex-1">
				<FaceTally max={MAX_FACES} tally={tallyFaces(wave.spawns)} />
			</span>
			<span className="text-muted-foreground text-xs tabular-nums">
				{DIFFICULTY_NAMES[level]} · {credits} credits · about {clock(length)}
			</span>
		</button>
	);
}

/** Whole waves to add to the mission. */
export function ReadyWaves({
	map,
	onPick,
}: {
	map: string;
	onPick: (wave: Wave) => void;
}) {
	const search = useReadyQuery();
	const tanks = hasTankPath(map);
	const found = findReady(wavesFor(tanks), search.query);
	return (
		<div className="grid gap-5" data-ready-waves="">
			<ReadyFilters label="Search waves" search={search} />
			{tanks ? null : <NoTanks what="waves with tanks are" />}
			{found.length > 0 ? (
				<div className={PRESET_CARDS}>
					{found.map((ready) => (
						<ReadyWaveCard
							key={ready.id}
							onPick={() => onPick(ready.wave)}
							ready={ready}
						/>
					))}
				</div>
			) : (
				<NothingFound onClear={search.clear} />
			)}
		</div>
	);
}

/** Stands first where a wave is picked. */
export function BlankWave({ onPick }: { onPick: () => void }) {
	return (
		<button
			className={cn(PRESET_CARD, "flex w-full items-center gap-3 p-3")}
			onClick={onPick}
			type="button"
		>
			<span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-tint-strong">
				<PlusIcon className="size-5" />
			</span>
			<span className="grid gap-0.5">
				<span className="font-semibold">Blank wave</span>
				<span className="text-muted-foreground text-xs">
					One squad of Scouts to change
				</span>
			</span>
		</button>
	);
}

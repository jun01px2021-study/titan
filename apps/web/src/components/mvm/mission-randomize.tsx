"use client";

// The Mission Maker's Randomize button (#1660): a whole mission, the open wave
// or one squad of it, as hard as asked and with the robots of a theme.

import { type ReactNode, useState } from "react";

import { RandomizeButton } from "@/components/studio/randomize/randomize-button";
import { RollChoices } from "@/components/studio/randomize/roll-choices";
import { useKeptChoice } from "@/components/studio/randomize/use-kept";
import type { PieceRef } from "@/lib/mvm/clipboard";
import type { Mission, Wave, WaveSpawn } from "@/lib/mvm/mission";
import { DIFFICULTY_NAMES } from "@/lib/mvm/presets/catalog";
import { LEVELS, type Level } from "@/lib/mvm/presets/ready";
import {
	kindOf,
	type PartId,
	ROLL_PARTS,
	type RollOptions,
	rollMission,
	rollSquad,
	rollWave,
} from "@/lib/mvm/randomize/roll";
import { THEMES, type ThemeId } from "@/lib/mvm/randomize/themes";
import { squadTitle } from "@/lib/mvm/squad-waits";
import { makeDice } from "@/lib/randomize/dice";
import { toast } from "@/lib/toast";

type Scope = "mission" | "squad" | "wave";

const SCOPES: readonly { id: Scope; name: string }[] = [
	{ id: "mission", name: "Whole mission" },
	{ id: "wave", name: "This wave" },
	{ id: "squad", name: "One squad" },
];
const LEVEL_CHOICES = LEVELS.map((id) => ({ id, name: DIFFICULTY_NAMES[id] }));
const LEVEL_IDS: readonly [Level, ...Level[]] = ["normal", ...LEVELS];
const THEME_IDS: readonly [ThemeId, ...ThemeId[]] = [
	"mixed",
	...THEMES.map(({ id }) => id),
];
const WAVE_COUNTS = ["3", "4", "5", "6", "7", "8"].map((id) => ({
	id,
	name: id,
}));
const WAVE_IDS: readonly [string, ...string[]] = [
	"6",
	...WAVE_COUNTS.map(({ id }) => id),
];

/** Every mission a roll led to, to know one when undo or redo is back at it. */
const rolled = new WeakSet<Mission>();

const NO_SQUADS = "This wave has no squads yet.";

const PART_WORDS: Readonly<Record<PartId, string>> = {
	giants: "giants and tanks",
	money: "money",
	robots: "robots",
	support: "support",
};

function rolledWords(
	parts: readonly PartId[],
	{ after, at, scope }: { after: Mission; at: number; scope: Scope },
	{ level, theme }: RollOptions
): string {
	const [only, ...more] = parts;
	const place = scope === "wave" ? `in wave ${at + 1}` : "across the mission";
	if (only && more.length === 0) {
		return `New ${PART_WORDS[only]} ${place}.`;
	}
	const kind = [
		DIFFICULTY_NAMES[level],
		...THEMES.filter(({ id }) => id === theme).map(({ name }) => name),
	].join(", ");
	if (scope === "wave") {
		return `A new wave ${at + 1}. ${kind}.`;
	}
	const count = after.waves.length;
	return `A new mission with ${count} ${count === 1 ? "wave" : "waves"}. ${kind}.`;
}

function rollOne(
	mission: Mission,
	{ squad, wave }: { squad: WaveSpawn; wave: Wave },
	parts: readonly PartId[],
	locked: readonly string[],
	options: RollOptions
): { after: Mission; said: string } | { why: string } {
	// A locked kind keeps its squads; what they pay is a part of its own.
	const own = kindOf(squad, mission.templates);
	const free = locked.includes(own)
		? parts.filter((part) => part === "money")
		: parts;
	if (free.length === 0) {
		const name = ROLL_PARTS.find(({ id }) => id === own)?.name;
		return { why: `Unlock ${name} to roll this squad.` };
	}
	const after = rollSquad(
		makeDice(),
		mission,
		{ spawnId: squad.id, waveId: wave.id },
		new Set(free),
		options
	);
	const now = after?.waves.find(({ id }) => id === wave.id);
	const next = now?.spawns.find(({ id }) => id === squad.id);
	if (!(after && now && next)) {
		return { why: "The wave needs a squad to beat. Add another one first." };
	}
	const title = squadTitle(now, next, after.templates);
	return {
		after,
		said: free.every((part) => part === "money")
			? `New money for ${title}.`
			: `A new squad: ${title}.`,
	};
}

export function MissionRandomize({
	at,
	canUndo,
	change,
	mission,
	onUndo,
	pressed,
	wave,
}: {
	/** Which wave is open. */
	at: number;
	canUndo: boolean;
	/** Makes it one step of the history; answers the mission as it became. */
	change: (next: Mission) => Mission;
	mission: Mission;
	onUndo: () => void;
	/** The wave or squad last pressed. */
	pressed: () => PieceRef | null;
	wave: Wave | undefined;
}) {
	const [scope, setScope] = useState<Scope>("mission");
	const [last, setLast] = useState<string>();
	const [level, setLevel] = useKeptChoice("mission.level", LEVEL_IDS);
	const [theme, setTheme] = useKeptChoice("mission.theme", THEME_IDS);
	const [count, setCount] = useKeptChoice("mission.waves", WAVE_IDS);

	const squadOf = (id: string | undefined) =>
		wave?.spawns.find((spawn) => spawn.id === id) ?? wave?.spawns[0];
	const squad = squadOf(last);
	const which =
		wave && squad
			? `Rolls ${squadTitle(wave, squad, mission.templates)} in wave ${at + 1}. Press another squad to roll that one.`
			: NO_SQUADS;

	const roll = (ids: readonly string[], locked: readonly string[]) => {
		const parts = ROLL_PARTS.map(({ id }) => id).filter((id) =>
			ids.includes(id)
		);
		const options: RollOptions = { level, theme, waves: Number(count) };
		if (scope === "mission") {
			const made = rollMission(makeDice(), mission, new Set(parts), options);
			rolled.add(change(made));
			return rolledWords(parts, { after: made, at, scope }, options);
		}
		if (!wave) {
			toast.info("Add a wave first, or roll the whole mission.");
			return null;
		}
		if (scope === "wave") {
			const open = new Set(parts);
			const made = rollWave(makeDice(), mission, wave.id, open, options);
			rolled.add(change(made));
			return rolledWords(parts, { after: made, at, scope }, options);
		}
		const target = squadOf(pressed()?.id);
		const made = target
			? rollOne(mission, { squad: target, wave }, parts, locked, options)
			: { why: NO_SQUADS };
		if ("why" in made) {
			toast.info(made.why);
			return null;
		}
		rolled.add(change(made.after));
		return made.said;
	};

	return (
		<KeepPressed onEnter={() => setLast(pressed()?.id)}>
			<RandomizeButton
				canUndo={canUndo && rolled.has(mission)}
				compact
				onRoll={roll}
				onUndo={onUndo}
				ownUndoKey
				parts={ROLL_PARTS}
				tool="mission"
			>
				<RollChoices
					choices={SCOPES}
					label="What to roll"
					onChange={setScope}
					value={scope}
				/>
				{scope === "squad" ? (
					<p className="text-muted-foreground text-sm">{which}</p>
				) : null}
				<RollChoices
					choices={LEVEL_CHOICES}
					label="Difficulty"
					onChange={setLevel}
					value={level}
				/>
				<RollChoices
					choices={THEMES}
					label="Theme"
					onChange={setTheme}
					value={theme}
				/>
				{scope === "mission" ? (
					<RollChoices
						choices={WAVE_COUNTS}
						label="Waves"
						onChange={setCount}
						value={count}
					/>
				) : null}
			</RandomizeButton>
		</KeepPressed>
	);
}

/** Its menu is not a place in the mission: the squad last pressed stays that. */
function KeepPressed({
	children,
	onEnter,
}: {
	children: ReactNode;
	onEnter: () => void;
}) {
	const enter = (event: { stopPropagation: () => void }) => {
		event.stopPropagation();
		onEnter();
	};
	const on = { onFocus: enter, onPointerDown: enter };
	return <div {...on}>{children}</div>;
}

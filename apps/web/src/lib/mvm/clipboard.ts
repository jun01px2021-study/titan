// Copy, cut and paste for the Mission Maker (#1618). What is copied is .pop
// text: `Wave`, `WaveSpawn` and `Mission` blocks with the templates and #base
// files their robots need. So it goes from one mission to another, and blocks
// copied out of a .pop file paste too. Pasted text is not trusted: only those
// blocks are taken, and the importer reads them.

import {
	block,
	isKey,
	type KvNode,
	kvWord,
	parseKv,
	writeKv,
} from "./keyvalues";
import {
	type Mission,
	type MissionEntry,
	newWave,
	type Wave,
	type WaveSpawn,
	withNewIds,
} from "./mission";
import { scheduleNodes } from "./pop-export";
import { importPop } from "./pop-import";
import {
	type PieceSource,
	usedTemplates,
	withKnownWaits,
	withSource,
} from "./presets/pieces";

export const PIECE_KINDS = ["entry", "spawn", "wave"] as const;
export type PieceKind = (typeof PIECE_KINDS)[number];

/** A wave, a squad or a support mission of the open mission. */
export interface PieceRef {
	id: string;
	kind: PieceKind;
}

interface Pieces {
	entries: MissionEntry[];
	spawns: WaveSpawn[];
	waves: Wave[];
}

export interface Clip extends PieceSource, Pieces {
	needsRafmod: boolean;
}

type ClipResult = { clip: Clip; ok: true } | { error: string; ok: false };

/** The size of the biggest .pop file the importer takes. */
const MAX_TEXT = 2_000_000;
/** Blocks inside blocks: far more than any popfile has. */
const MAX_DEPTH = 40;

const has = (refs: readonly PieceRef[], kind: PieceKind) => {
	const ids = new Set(refs.filter((r) => r.kind === kind).map((r) => r.id));
	return ({ id }: { id: string }) => ids.has(id);
};

/** The pieces themselves, in the mission's order. */
export function piecesOf(mission: Mission, refs: readonly PieceRef[]): Pieces {
	return {
		entries: mission.missions.filter(has(refs, "entry")),
		spawns: mission.waves
			.flatMap((wave) => wave.spawns)
			.filter(has(refs, "spawn")),
		waves: mission.waves.filter(has(refs, "wave")),
	};
}

/** The mission with the pieces taken out. */
export function withoutPieces(
	mission: Mission,
	refs: readonly PieceRef[]
): Mission {
	const entry = has(refs, "entry");
	const spawn = has(refs, "spawn");
	const wave = has(refs, "wave");
	return {
		...mission,
		missions: mission.missions.filter((one) => !entry(one)),
		waves: mission.waves
			.filter((one) => !wave(one))
			.map((one) =>
				one.spawns.some(spawn)
					? { ...one, spawns: one.spawns.filter((s) => !spawn(s)) }
					: one
			),
	};
}

const counted = (count: number, one: string): string[] =>
	count > 0 ? [`${count} ${one}${count === 1 ? "" : "s"}`] : [];

/** "2 squads", for what is said about them. */
export const piecesLabel = ({ entries, spawns, waves }: Pieces): string =>
	[
		...counted(waves.length, "wave"),
		...counted(spawns.length, "squad"),
		...counted(entries.length, "support mission"),
	].join(", ");

const childrenOf = ({ value }: KvNode): KvNode[] =>
	Array.isArray(value) ? value : [];

/** What the text on the clipboard starts with. */
const CLIP_LINE = "// titan.tf Mission Maker: ";
const CLIP_LINES = /^\/\/ titan\.tf Mission Maker: .*$/gm;

/** The pieces as text for the clipboard, with what they need. */
export function writePieces(mission: Mission, pieces: Pieces): string {
	const carrier: Wave = {
		checkpoint: false,
		extra: [],
		id: "",
		relays: false,
		spawns: pieces.spawns,
		waitWhenDone: "",
	};
	const written = scheduleNodes({
		...mission,
		extra: [],
		missions: pieces.entries,
		templates: [],
		waves: [...pieces.waves, carrier],
	});
	const waves = written.filter((node) => isKey(node, "Wave"));
	const nodes = [
		...waves.slice(0, -1),
		...waves.slice(-1).flatMap(childrenOf),
		...written.filter((node) => isKey(node, "Mission")),
	];
	const templates = usedTemplates(nodes, mission);
	return [
		`${CLIP_LINE}${piecesLabel(pieces)}`,
		...mission.bases
			.filter((base) => base.trim())
			.map((base) => `#base ${kvWord(base.trim())}`),
		writeKv([
			...(templates.length > 0 ? [block("Templates", templates)] : []),
			...nodes,
		]),
		"",
	].join("\n");
}

function tooDeep(nodes: readonly KvNode[]): boolean {
	let level = [...nodes];
	for (let depth = 0; depth < MAX_DEPTH; depth += 1) {
		level = level.flatMap(childrenOf);
	}
	return level.length > 0;
}

const NOTHING =
	"There is no wave, squad or support mission on the clipboard. Copy one first.";

/** Reads text from the clipboard, or says why there is nothing to paste. */
export function readPieces(text: string): ClipResult {
	const parsed =
		text.length > MAX_TEXT ? null : parseKv(text.replace(CLIP_LINES, ""));
	if (!parsed?.ok || tooDeep(parsed.file.nodes)) {
		return { error: NOTHING, ok: false };
	}
	const { bases, nodes } = parsed.file;
	const blocks = (key: string) =>
		nodes.filter((node) => isKey(node, key) && Array.isArray(node.value));
	if (blocks("WaveSchedule").length > 0) {
		return {
			error: "That is a whole mission. Open it with Import .pop.",
			ok: false,
		};
	}
	const schedule = block("WaveSchedule", [
		...blocks("Templates"),
		...blocks("Mission"),
		...blocks("Wave"),
		block("Wave", blocks("WaveSpawn")),
	]);
	const read = importPop(
		[...bases.map((base) => `#base ${kvWord(base)}`), writeKv([schedule])].join(
			"\n"
		),
		{ map: "" }
	);
	if (!read.ok) {
		return { error: NOTHING, ok: false };
	}
	const { missions: entries, needsRafmod, templates, waves } = read.mission;
	const clip: Clip = {
		bases: read.mission.bases,
		entries,
		needsRafmod,
		spawns: waves.at(-1)?.spawns ?? [],
		templates,
		waves: waves.slice(0, -1),
	};
	return entries.length + clip.spawns.length + clip.waves.length > 0
		? { clip, ok: true }
		: { error: NOTHING, ok: false };
}

/** `list` with `added` right after the item called `id`, else at the end. */
function putAfter<T extends { id: string }>(
	list: readonly T[],
	added: readonly T[],
	id: string | undefined
): T[] {
	const at = list.findIndex((item) => item.id === id);
	const end = at < 0 ? list.length : at + 1;
	return [...list.slice(0, end), ...added, ...list.slice(end)];
}

/** Where a paste goes: the open wave, and the piece it comes after. */
interface PastePlace {
	after?: string;
	waveId: string | undefined;
}

/**
 * The mission with the pieces added under new ids: waves after the open one,
 * squads in it, support missions with the others. Also answers the first
 * piece that was added, and the wave to have open.
 */
export function pastePieces(
	mission: Mission,
	clip: Clip,
	{ after, waveId }: PastePlace
): { first: PieceRef | null; mission: Mission; waveId: string | undefined } {
	const waves = clip.waves.map(withNewIds);
	const spawns = clip.spawns.map(withNewIds);
	const entries = clip.entries.map(withNewIds);
	const ready = withSource(mission, clip, [
		...waves.flatMap((wave) => wave.spawns),
		...spawns,
		...entries,
	]);
	const before =
		spawns.length > 0 && ready.waves.length === 0
			? [{ ...newWave(), spawns: [] }]
			: ready.waves;
	const into = before.find((wave) => wave.id === waveId) ?? before.at(-1);
	const filled = before.map((wave) =>
		wave === into && spawns.length > 0
			? {
					...wave,
					spawns: putAfter(wave.spawns, withKnownWaits(spawns, wave), after),
				}
			: wave
	);
	const [firstWave] = waves;
	const [firstSpawn] = spawns;
	const [firstEntry] = entries;
	return {
		first:
			(firstSpawn && { id: firstSpawn.id, kind: "spawn" }) ??
			(firstWave && { id: firstWave.id, kind: "wave" }) ??
			(firstEntry && { id: firstEntry.id, kind: "entry" }) ??
			null,
		mission: {
			...ready,
			missions: putAfter(ready.missions, entries, after),
			needsRafmod: ready.needsRafmod || clip.needsRafmod,
			waves: putAfter(filled, waves, into?.id),
		},
		waveId: firstSpawn ? into?.id : (firstWave?.id ?? waveId),
	};
}

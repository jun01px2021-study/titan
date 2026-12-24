// A .pop file read into a Mission Maker document (#919). Every key the editor
// has a field for lands in it; anything else (rafmod's keys, outputs, sounds,
// Squad and RandomChoice spawners) is kept as written, so exporting gives the
// same mission back. `#base` files are not fetched: ./pop-bases merges those
// a maker chose along with the mission.

import {
	childText,
	isKey,
	type KvNode,
	type KvNote,
	parseKv,
} from "./keyvalues";
import {
	type Mission,
	type MissionEntry,
	newId,
	OBJECTIVES,
	type Spawner,
	STOCK_MVM_MAPS,
	type Wave,
	type WaveSpawn,
} from "./mission";
import { usesNonStockKeys } from "./mission-checks";
import { type BaseFiles, mergeBases } from "./pop-bases";
import { spawnerNodes } from "./pop-export";
import { keepNote, notesOf } from "./pop-notes";
import {
	children,
	fields,
	isOn,
	oneOf,
	type Reader,
	readInto,
	readSpawner,
	text,
} from "./pop-read";

export type ImportResult =
	| { error: string; ok: false }
	| {
			/** What was put right or left out to read the file, for its maker. */
			mended: string[];
			/** `#base` files that neither TF2 ships nor `files` has. */
			missing: string[];
			mission: Mission;
			ok: true;
	  };

const RAFMOD_MARK = /needs rafmod/i;
/** The line ./pop-export puts on top; it writes it anew each time. */
const OUR_LINE =
	/^ (?:Needs rafmod \([^)]*\)\. )?Made with titan\.tf Mission Maker\.$/;
const POP_SUFFIX = /\.pop$/i;

const spawnField = fields<WaveSpawn>();
const waveField = fields<Wave>();
const entryField = fields<MissionEntry>();
const missionField = fields<Mission>();

interface HasSpawner {
	extra: KvNode[];
	spawner: Spawner | null;
}

/**
 * A reader for the one spawner of a WaveSpawn or Mission. The game sends the
 * last one; those before it stay as written, in front of it.
 */
function spawnerField<T extends HasSpawner>(): Reader<T> {
	return (target, node) => {
		const spawner = readSpawner(node);
		if (spawner) {
			target.extra.push(...spawnerNodes(target.spawner));
			target.spawner = spawner;
		}
		return spawner !== null;
	};
}

// A blank Where is a real one: the game takes the spawn points without a name.
function whereField<T extends { where: string[] }>(): Reader<T> {
	return (target, node) => {
		const value = text(node);
		if (!value?.trim()) {
			return false;
		}
		target.where.push(value);
		return true;
	};
}

function spawnerReaders<T extends HasSpawner>() {
	const read = spawnerField<T>();
	return {
		mob: read,
		randomchoice: read,
		sentrygun: read,
		squad: read,
		tank: read,
		tfbot: read,
	};
}

const WAVE_SPAWN_READERS: Record<string, Reader<WaveSpawn>> = {
	...spawnerReaders<WaveSpawn>(),
	maxactive: spawnField.text("maxActive"),
	name: spawnField.text("name"),
	spawncount: spawnField.text("spawnCount"),
	support: (spawn, node) => {
		const value = text(node) ?? "";
		if (value.trim().toLowerCase() === "limited") {
			spawn.support = "limited";
			return true;
		}
		if (!isOn(value)) {
			return false;
		}
		spawn.support = "unlimited";
		return true;
	},
	totalcount: spawnField.text("totalCount"),
	totalcurrency: spawnField.text("totalCurrency"),
	waitbeforestarting: spawnField.text("waitBeforeStarting"),
	waitbetweenspawns: (spawn, node) =>
		!spawn.afterDeath && spawnField.text("waitBetweenSpawns")(spawn, node),
	waitbetweenspawnsafterdeath: (spawn, node) => {
		const value = text(node);
		if (value === null || spawn.waitBetweenSpawns) {
			return false;
		}
		spawn.waitBetweenSpawns = value;
		spawn.afterDeath = true;
		return true;
	},
	waitforalldead: spawnField.text("waitForAllDead"),
	waitforallspawned: spawnField.text("waitForAllSpawned"),
	where: whereField<WaveSpawn>(),
};

function readWaveSpawn(node: KvNode): WaveSpawn {
	const spawn: WaveSpawn = {
		afterDeath: false,
		extra: [],
		id: newId(),
		maxActive: "",
		name: "",
		spawnCount: "",
		spawner: null,
		support: "off",
		totalCount: "",
		totalCurrency: "",
		waitBeforeStarting: "",
		waitBetweenSpawns: "",
		waitForAllDead: "",
		waitForAllSpawned: "",
		where: [],
		...notesOf(node),
	};
	return readInto(spawn, children(node) ?? [], WAVE_SPAWN_READERS);
}

/** Whether an output only triggers `target`, as Valve's missions write it. */
function isRelay(node: KvNode | undefined, target: string): boolean {
	const nodes = node ? children(node) : null;
	return (
		nodes?.length === 2 &&
		// One with a comment or a condition inside stays as it was written.
		[node, ...nodes].every((one) => !one?.when) &&
		nodes.every((one) => !one.note) &&
		childText(nodes, "Target").toLowerCase() === target &&
		childText(nodes, "Action").toLowerCase() === "trigger"
	);
}

const WAVE_READERS: Record<string, Reader<Wave>> = {
	checkpoint: (wave, node) => {
		wave.checkpoint = isOn(text(node) ?? "");
		return wave.checkpoint;
	},
	waitwhendone: waveField.text("waitWhenDone"),
	wavespawn: (wave, node) => {
		if (!children(node)) {
			return false;
		}
		wave.spawns.push(readWaveSpawn(node));
		return true;
	},
};

function readWave(node: KvNode): Wave {
	const nodes = children(node) ?? [];
	const start = nodes.find((one) => isKey(one, "StartWaveOutput"));
	const done = nodes.find((one) => isKey(one, "DoneOutput"));
	const relays =
		isRelay(start, "wave_start_relay") && isRelay(done, "wave_finished_relay");
	const wave: Wave = {
		checkpoint: false,
		extra: [],
		id: newId(),
		relays,
		spawns: [],
		waitWhenDone: "",
		...notesOf(node),
	};
	if (relays && start && done) {
		keepNote(wave, start);
		keepNote(wave, done);
	}
	const rest = relays
		? nodes.filter((one) => one !== start && one !== done)
		: nodes;
	return readInto(wave, rest, WAVE_READERS);
}

const MISSION_READERS: Record<string, Reader<MissionEntry>> = {
	...spawnerReaders<MissionEntry>(),
	beginatwave: entryField.text("beginAtWave"),
	cooldowntime: entryField.text("cooldownTime"),
	desiredcount: entryField.text("desiredCount"),
	initialcooldown: entryField.text("initialCooldown"),
	objective: entryField.list("objective", OBJECTIVES),
	runforthismanywaves: entryField.text("runForWaves"),
	where: whereField<MissionEntry>(),
};

function readMissionEntry(node: KvNode): MissionEntry | null {
	const nodes = children(node) ?? [];
	const objective = oneOf(OBJECTIVES, childText(nodes, "Objective"));
	if (!objective) {
		return null;
	}
	const entry: MissionEntry = {
		beginAtWave: "",
		cooldownTime: "",
		desiredCount: "",
		extra: [],
		id: newId(),
		initialCooldown: "",
		objective,
		runForWaves: "",
		spawner: null,
		where: [],
		...notesOf(node),
	};
	return readInto(entry, nodes, MISSION_READERS);
}

const SCHEDULE_READERS: Record<string, Reader<Mission>> = {
	advanced: (mission, node) => {
		mission.advanced = isOn(text(node) ?? "");
		return mission.advanced;
	},
	canbotsattackwhileinspawnroom: (mission, node) => {
		const value = text(node);
		// Any other word is a yes to the game, "0" too.
		mission.canBotsAttackInSpawn = !["false", "no"].includes(
			value?.toLowerCase() ?? ""
		);
		return value !== null;
	},
	eventpopfile: (mission, node) => {
		mission.eventHalloween = text(node)?.toLowerCase() === "halloween";
		return mission.eventHalloween;
	},
	fixedrespawnwavetime: (mission, node) => {
		mission.fixedRespawnWaveTime = isOn(text(node) ?? "");
		return mission.fixedRespawnWaveTime;
	},
	mission: (mission, node) => {
		const entry = readMissionEntry(node);
		if (entry) {
			mission.missions.push(entry);
		}
		return entry !== null;
	},
	respawnwavetime: missionField.text("respawnWaveTime"),
	startingcurrency: missionField.text("startingCurrency"),
	templates: (mission, node) => {
		const nodes = children(node);
		if (!nodes || mission.templates.length > 0) {
			return false;
		}
		mission.templates = nodes;
		return true;
	},
	wave: (mission, node) => {
		if (!children(node)) {
			return false;
		}
		mission.waves.push(readWave(node));
		return true;
	},
};

/** The map a file name starts with: the longest that fits, if one does. */
function mapOf(fileName: string, maps: readonly string[]): string | null {
	const base = fileName.toLowerCase().replace(POP_SUFFIX, "");
	const fitting = [...STOCK_MVM_MAPS, ...maps].filter(
		(map) => base === map || base.startsWith(`${map}_`)
	);
	return fitting.toSorted((a, b) => b.length - a.length)[0] ?? null;
}

/** A mission name from a file name: `mvm_decoy_advanced1.pop` → `advanced1`. */
function nameOf(fileName: string, map: string | null): string {
	const base = fileName.replace(POP_SUFFIX, "");
	const name = map ? base.slice(map.length + 1) : base;
	return name || "Imported mission";
}

export interface ImportOptions {
	/** The uploaded file's name, for the map and the mission name. */
	fileName?: string;
	/** The files its `#base` lines name, TF2's own included. */
	files?: BaseFiles;
	/** The map to use when the file name does not say. */
	map: string;
	/** Maps a file name can start with, besides Valve's. */
	maps?: readonly string[];
}

const notOurs = (line: string) => !OUR_LINE.test(line);

/** The comments of the file, without the line of ours. */
function fileNotes(
	{ note }: KvNode,
	head: readonly string[],
	tail: string[]
): Pick<Mission, "fileNotes" | "notes"> {
	const { above = [], ...rest }: KvNote = note ?? {};
	const kept = { above: above.filter(notOurs), head: head.filter(notOurs) };
	const own: KvNote =
		kept.above.length > 0 ? { ...rest, above: kept.above } : rest;
	const hasOwn = Object.keys(own).length > 0;
	const hasEnds = kept.head.length + tail.length > 0;
	return {
		...(hasOwn ? { notes: { own } } : {}),
		...(hasEnds ? { fileNotes: { head: kept.head, tail } } : {}),
	};
}

/** The blocks after the first, which the game does not read. */
function leftOut(after: readonly KvNode[]): string[] {
	const names = after.map(({ key }) => key).join(", ");
	return names
		? [
				`The game reads only the first block of the file. Left out after it: ${names}. A } too many before it can cause this.`,
			]
		: [];
}

/**
 * Reads a whole .pop file, or says why it cannot. What the game reads in
 * spite of a mistake is read too, and named in `mended`.
 */
export function importPop(
	source: string,
	options: ImportOptions
): ImportResult {
	const parsed = parseKv(source, { mend: true });
	if (!parsed.ok) {
		return parsed;
	}
	const { mended, nodes, tail } = parsed.file;
	const at = nodes.findIndex((node) => Array.isArray(node.value));
	const schedule = nodes[at];
	if (!schedule) {
		return { error: "There is no WaveSchedule block in this file", ok: false };
	}
	const merged = mergeBases(
		children(schedule) ?? [],
		parsed.file.bases,
		options.files
	);
	const head = [...parsed.file.head, ...merged.head];
	const fileName = options.fileName ?? "";
	const map = mapOf(fileName, options.maps ?? []);
	const ours = [...head, ...(schedule.note?.above ?? [])].find((line) =>
		OUR_LINE.test(line)
	);
	const mission: Mission = {
		advanced: false,
		bases: merged.bases,
		canBotsAttackInSpawn: true,
		eventHalloween: false,
		extra: [],
		fixedRespawnWaveTime: false,
		map: map ?? options.map,
		missions: [],
		name: nameOf(fileName, map),
		needsRafmod: RAFMOD_MARK.test(ours ?? source),
		respawnWaveTime: "",
		schema: 1,
		startingCurrency: "",
		templates: [],
		waves: [],
		...fileNotes(schedule, head, tail),
	};
	readInto(mission, merged.nodes, SCHEDULE_READERS);
	// A mission with keys the stock game does not read was made for rafmod.
	mission.needsRafmod ||= usesNonStockKeys(mission);
	const rest = nodes.slice(at + 1);
	return {
		mended: [...mended, ...merged.mended, ...leftOut(rest)],
		missing: merged.missing,
		mission,
		ok: true,
	};
}

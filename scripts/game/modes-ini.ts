/**
 * Reads the game mode files of titan-modes
 * (`game/tf/addons/sourcemod/configs/titan/modes/*.ini`; `_sets.ini` there
 * explains the format) the way the plugin does, and fails on anything the
 * plugin would log as an error.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const MODES_DIR = "game/tf/addons/sourcemod/configs/titan/modes";
const SETS_FILE = "_sets.ini";

/** The columns of titan-law and the counters hold 63 characters. */
const CODE_RE = /^[a-z][a-z0-9_]{0,62}$/;
const ID_RE = /^[a-z0-9-]{1,31}$/;
const SECTION_RE = /^\[([^\]]+)\]$/;
const OBJECTIVE_RE = /^objective\s+(\S+)$/;
const WHO_RE = /^(?:all|(?:userid|client|bytes|team):\S+)$/;
const CONDITION_RE = /^[^=!<>]+(?:=|!=|>=|<=)\S*$/;
/** An output of a map entity: "logic_relay.OnTrigger". */
const OUTPUT_RE = /^\w+\.On\w+$/;
const SPACES = /\s+/;

const SOURCE_KINDS = ["command", "event", "forward", "output"] as const;
type SourceKind = (typeof SOURCE_KINDS)[number];
const isSource = (key: string): key is SourceKind =>
	SOURCE_KINDS.some((kind) => kind === key);

export interface ModeObjective {
	class: "amount" | "count";
	code: string;
	description: string;
	label: string;
	/** Players may use it in their own jobs. */
	player: boolean;
	/** `event`, `forward`, `command` and `output` lines. */
	sources: { kind: SourceKind; name: string }[];
}

export interface GameMode {
	id: string;
	/** Standard codes of `law =`. */
	law: string[];
	maps: string[];
	name: string;
	objectives: ModeObjective[];
	plugins: string[];
	servertypes: string[];
	sets: string[];
}

export interface GameModes {
	modes: GameMode[];
	sets: Record<string, string[]>;
}

interface Line {
	at: string;
	key: string;
	section: string;
	value: string;
}

const words = (text: string) => text.split(SPACES).filter(Boolean);

/** `key = value` lines with their section; comments are lines that start with ";". */
function iniLines(file: string, text: string): Line[] {
	const out: Line[] = [];
	let section = "";
	for (const [i, raw] of text.split("\n").entries()) {
		const line = raw.trim();
		if (line === "" || line.startsWith(";")) {
			continue;
		}
		const at = `${file}:${i + 1}`;
		const header = SECTION_RE.exec(line);
		if (header) {
			section = header[1] ?? "";
			continue;
		}
		const equals = line.indexOf("=");
		if (equals < 1) {
			throw new Error(`${at}: expected "key = value"`);
		}
		out.push({
			at,
			key: line.slice(0, equals).trim(),
			section,
			value: line.slice(equals + 1).trim(),
		});
	}
	return out;
}

function parseSource(at: string, kind: SourceKind, value: string) {
	const [name, ...tokens] = words(value);
	let who = false;
	for (const token of tokens) {
		const equals = token.indexOf("=");
		const key = token.slice(0, equals);
		const rest = token.slice(equals + 1);
		const ok =
			((key === "who" || key === "target") && WHO_RE.test(rest)) ||
			((key === "amount" || key === "once") && rest !== "") ||
			(key === "if" && CONDITION_RE.test(rest));
		if (!ok) {
			throw new Error(`${at}: cannot read "${token}"`);
		}
		who ||= key === "who";
	}
	if (!(name && who)) {
		throw new Error(`${at}: needs a name and who=`);
	}
	if (kind === "output" && !OUTPUT_RE.test(name)) {
		throw new Error(`${at}: "${name}" is no <classname>.<Output>`);
	}
	return { kind, name };
}

function objectiveKey(objective: ModeObjective, line: Line): void {
	const { at, key, value } = line;
	if (key === "label" || key === "description") {
		objective[key] = value;
	} else if (key === "class" && (value === "count" || value === "amount")) {
		objective.class = value;
	} else if (key === "player" && (value === "yes" || value === "no")) {
		objective.player = value === "yes";
	} else if (isSource(key)) {
		objective.sources.push(parseSource(at, key, value));
	} else {
		throw new Error(`${at}: cannot read "${key} = ${value}"`);
	}
}

function modeKey(mode: GameMode, line: Line): void {
	const { at, key, section, value } = line;
	const place = `${section}.${key}`;
	if (place === ".name") {
		mode.name = value;
	} else if (place === "detect.servertype") {
		mode.servertypes = value.split("|").map((v) => v.trim());
	} else if (place === "detect.plugin") {
		mode.plugins = words(value);
	} else if (place === "detect.map") {
		mode.maps = words(value);
	} else if (place === "track.sets") {
		mode.sets = words(value);
	} else if (place === "track.law") {
		mode.law = words(value);
	} else {
		throw new Error(`${at}: unknown key "${key}"`);
	}
}

/** One mode file. `id` is the file name without `.ini`. */
export function parseMode(id: string, text: string): GameMode {
	const file = `${id}.ini`;
	if (!ID_RE.test(id)) {
		throw new Error(`${file}: use a-z, 0-9 and "-" for the file name`);
	}
	const mode: GameMode = {
		id,
		law: [],
		maps: [],
		name: "",
		objectives: [],
		plugins: [],
		servertypes: [],
		sets: [],
	};
	for (const line of iniLines(file, text)) {
		const own = OBJECTIVE_RE.exec(line.section);
		if (!own) {
			modeKey(mode, line);
			continue;
		}
		const code = own[1] ?? "";
		let objective = mode.objectives.find((o) => o.code === code);
		if (!objective) {
			objective = {
				class: "count",
				code,
				description: "",
				label: "",
				player: false,
				sources: [],
			};
			mode.objectives.push(objective);
		}
		objectiveKey(objective, line);
	}
	if (!mode.name) {
		throw new Error(`${file}: no name`);
	}
	for (const o of mode.objectives) {
		if (!(CODE_RE.test(o.code) && o.label && o.description)) {
			throw new Error(
				`${file}: [objective ${o.code}] needs a code of a-z, 0-9 and "_" that starts with a letter, a label and a description`
			);
		}
	}
	return mode;
}

/** The named sets of standard codes in `_sets.ini`. */
export function parseSets(text: string): Record<string, string[]> {
	const sets: Record<string, string[]> = {};
	for (const { at, key, section, value } of iniLines(SETS_FILE, text)) {
		if (section !== "sets") {
			throw new Error(`${at}: only [sets] belongs here`);
		}
		sets[key] = words(value);
	}
	return sets;
}

/** Every mode file of the repo, by file name. */
export function readGameModes(root: string): GameModes {
	const dir = join(root, MODES_DIR);
	const sets = parseSets(readFileSync(join(dir, SETS_FILE), "utf8"));
	const modes = readdirSync(dir)
		.filter((f) => f.endsWith(".ini") && !f.startsWith("_"))
		.sort()
		.map((f) =>
			parseMode(f.slice(0, -".ini".length), readFileSync(join(dir, f), "utf8"))
		);
	const names = new Set<string>();
	const codes = new Set(Object.values(sets).flat());
	for (const mode of modes) {
		for (const set of mode.sets) {
			if (!Object.hasOwn(sets, set)) {
				throw new Error(`${mode.id}.ini: no set "${set}" in ${SETS_FILE}`);
			}
		}
		if (names.has(mode.name.toLowerCase())) {
			throw new Error(`${mode.id}.ini: a second mode named "${mode.name}"`);
		}
		names.add(mode.name.toLowerCase());
		for (const { code } of mode.objectives) {
			if (codes.has(code)) {
				throw new Error(`${mode.id}.ini: "${code}" is used twice`);
			}
			codes.add(code);
		}
	}
	return { modes, sets };
}

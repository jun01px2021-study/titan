/**
 * Where each file of a plugin upload goes, and which files are refused. The
 * page uses it for the preview; the server runs the same rules again on what
 * arrives, and `game/server/plugin_uploads.py` checks every path once more
 * before it writes. A path is always relative to `addons/sourcemod/`.
 */
import { lockedReason } from "./plugin-upload-locks";
import { isHiddenHostPath } from "./staff-server-hosts";

export const UPLOAD_ROOTS = [
	"plugins",
	"gamedata",
	"translations",
	"configs",
	"data",
] as const;
export type UploadRoot = (typeof UPLOAD_ROOTS)[number];

/** Everything of one upload together. The body limit of app.ts sits just above it. */
export const PLUGIN_UPLOAD_MAX_BYTES = 8 * 1024 * 1024;
/** The upload with its form around it (paths and targets). */
export const PLUGIN_UPLOAD_BODY_BYTES = PLUGIN_UPLOAD_MAX_BYTES + 512 * 1024;
export const PLUGIN_UPLOADS_PATH = "/api/servers/admin/plugin-uploads";
export const PLUGIN_UPLOAD_TEXT_MAX_BYTES = 1024 * 1024;
export const PLUGIN_UPLOAD_MAX_FILES = 100;
export const PLUGIN_UPLOAD_PATH_MAX = 160;
const MAX_SEGMENTS = 6;

const SEGMENT_RE = /^[A-Za-z0-9_+-][A-Za-z0-9_.+-]{0,95}$/;
const NEVER_IN_PATH_RE = /[\\:]/;
const SMX_RE = /\.smx$/i;
const PHRASES_FILE_RE = /\.phrases\.txt$/i;
const SOURCE_RE =
	/(?:^|\/)scripting\/|\.(?:sp|inc|md)$|(?:^|\/)(?:license|readme|changelog)(?:\.txt)?$/i;
const TXT_ROOTS: ReadonlySet<string> = new Set(["gamedata", "translations"]);
const SETTINGS_FILE_RE = /\.(?:cfg|ini|txt|json|kv)$/;
const GAMEDATA_HEAD_RE = /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*"?Games"?\s*\{/;
const SOURCEMOD = "addons/sourcemod/";

export interface UploadPlace {
	/** Where it goes; null when it is refused or left out. */
	path: string | null;
	/** Why the upload cannot be saved with this file. */
	problem: string | null;
	/** Why the file is left out; the rest can still be saved. */
	skipped: string | null;
}

const refuse = (problem: string): UploadPlace => ({
	path: null,
	problem,
	skipped: null,
});

export const isUploadRoot = (value: string): value is UploadRoot =>
	(UPLOAD_ROOTS as readonly string[]).includes(value);

const NOT_A_PATH =
	"The path is not allowed. Use letters, digits, dots, dashes and underscores in file and folder names";

/** File type each folder takes. */
function typeProblem(root: UploadRoot, path: string): string | null {
	const lower = path.toLowerCase();
	if (root === "plugins") {
		return lower.endsWith(".smx") ? null : "Only .smx files go in plugins";
	}
	if (TXT_ROOTS.has(root)) {
		return lower.endsWith(".txt") ? null : `Only .txt files go in ${root}`;
	}
	return SETTINGS_FILE_RE.test(lower)
		? null
		: `Only .cfg, .ini, .txt, .json and .kv files go in ${root}`;
}

/**
 * Why a final path may not be written; null when it may. Holds for every path
 * that is stored: a known folder, no way out of it, the right file type, and
 * nothing that Titan or SourceMod owns.
 */
export function uploadPathProblem(path: string): string | null {
	const segments = path.split("/");
	const [root = ""] = segments;
	if (
		path.length > PLUGIN_UPLOAD_PATH_MAX ||
		segments.length < 2 ||
		segments.length > MAX_SEGMENTS ||
		!segments.every((segment) => SEGMENT_RE.test(segment))
	) {
		return NOT_A_PATH;
	}
	if (!isUploadRoot(root)) {
		return `Files can go in ${UPLOAD_ROOTS.join(", ")}`;
	}
	if (root === "plugins" && segments.length !== 2) {
		return "A plugin goes right in the plugins folder";
	}
	if (isHiddenHostPath(path)) {
		return "Files with keys or passwords cannot be uploaded";
	}
	return typeProblem(root, path) ?? lockedReason(path);
}

/** The folder of a file that came without one. */
function guessRoot(name: string, head: string): UploadRoot {
	if (SMX_RE.test(name)) {
		return "plugins";
	}
	if (PHRASES_FILE_RE.test(name)) {
		return "translations";
	}
	return GAMEDATA_HEAD_RE.test(head) ? "gamedata" : "configs";
}

/** The part of a dropped path from its sourcemod folder on; null when it names none. */
function fromRoot(raw: string): string[] | null {
	const at = raw.toLowerCase().lastIndexOf(SOURCEMOD);
	const segments = (at < 0 ? raw : raw.slice(at + SOURCEMOD.length)).split("/");
	const root = segments.findIndex(
		(segment, index) =>
			index < segments.length - 1 && isUploadRoot(segment.toLowerCase())
	);
	if (root < 0) {
		return null;
	}
	const [first = "", ...rest] = segments.slice(root);
	return [first.toLowerCase(), ...rest];
}

/**
 * The place of one uploaded file. `raw` is its name or its path in the dropped
 * folder; `head` the start of its text, to tell gamedata from a config.
 */
export function placeUpload(raw: string, head = ""): UploadPlace {
	const segments = raw.split("/");
	if (
		raw.startsWith("/") ||
		NEVER_IN_PATH_RE.test(raw) ||
		segments.some((s) => s === "" || s === "." || s === "..")
	) {
		return refuse(NOT_A_PATH);
	}
	if (SOURCE_RE.test(raw)) {
		return {
			path: null,
			problem: null,
			skipped: "Source code and notes stay out: a server does not need them",
		};
	}
	const name = segments.at(-1) ?? "";
	const found = fromRoot(raw);
	const path = SMX_RE.test(name)
		? `plugins/${name.replace(SMX_RE, ".smx")}`
		: (found ?? [guessRoot(name, head), name]).join("/");
	const problem = uploadPathProblem(path);
	return problem ? refuse(problem) : { path, problem: null, skipped: null };
}

// Domain contract: server-admin, the files each game server has besides its
// plugins (titantf/titan#1076): gamedata, phrases, configs, data, extensions
// and server settings. Staff see them on the server's Files tab.
//
//   POST /plugins/files   once per map, in parts: names, sizes and times,
//                         never contents
//
// The plugins themselves are in `POST /plugins/report` (./server-plugins.ts).
import { z } from "zod";

/**
 * The folders of a report. All are below `addons/sourcemod/`, except `cfg`,
 * which is the game's own settings folder.
 */
export const SERVER_FILE_ROOTS = [
	"cfg",
	"configs",
	"data",
	"extensions",
	"gamedata",
	"translations",
] as const;
export type ServerFileRoot = (typeof SERVER_FILE_ROOTS)[number];

/** Most files in one part (the whole body must also fit in 64 KB). */
export const SERVER_FILES_MAX = 600;
/** Most parts of one list. */
export const SERVER_FILES_PARTS_MAX = 10;
export const SERVER_FILE_PATH_MAX = 128;
export const SERVER_FILE_LANGUAGES_MAX = 60;

/** Letters, digits, `_ . + -`, one to five parts, no part starting with a dot. */
const PATH_TAIL_RE =
	/^[A-Za-z0-9_+-][A-Za-z0-9_.+-]*(?:\/[A-Za-z0-9_+-][A-Za-z0-9_.+-]*){0,4}$/;
const LANGUAGE_RE = /^[a-z][a-z0-9_-]{1,7}$/;

/** The folder a path starts with; null when it is none of a report. */
export const serverFileRoot = (path: string): ServerFileRoot | null =>
	SERVER_FILE_ROOTS.find((root) => path.startsWith(`${root}/`)) ?? null;

export function isServerFilePath(path: string): boolean {
	const root = serverFileRoot(path);
	return (
		root !== null &&
		path.length <= SERVER_FILE_PATH_MAX &&
		PATH_TAIL_RE.test(path.slice(root.length + 1))
	);
}

/** Folder levels a server reads below each folder (`filereport.sp`). */
const LISTED_LEVELS: Record<ServerFileRoot, number> = {
	cfg: 1,
	configs: 3,
	data: 2,
	extensions: 1,
	gamedata: 2,
	translations: 1,
};
/** A SteamID or a date in a name: a server does not list such a file. */
const LONG_NUMBER_RE = /\d{8}[^/]*$/;

/** Would a server that has this file list it? */
export function isListedServerFile(path: string): boolean {
	const root = serverFileRoot(path);
	return (
		root !== null &&
		isServerFilePath(path) &&
		path.split("/").length - 2 <= LISTED_LEVELS[root] &&
		!LONG_NUMBER_RE.test(path)
	);
}

/** A language folder of `translations/`, as SourceMod names it. */
const Language = z
	.string()
	.refine((code) => LANGUAGE_RE.test(code), "Not a language");

/** One file of a report. */
export const ServerFileEntry = z.object({
	/** When the file last changed, in seconds since 1970. */
	changed: z.number().int().min(0),
	/**
	 * Phrases only: the languages that also have this file
	 * (`translations/de/x.phrases.txt` is `de` on `translations/x.phrases.txt`).
	 */
	languages: z.array(Language).max(SERVER_FILE_LANGUAGES_MAX).optional(),
	path: z.string().refine(isServerFilePath, "Not a file of a reported folder"),
	/** Bytes. */
	size: z.number().int().min(0),
});
export type ServerFileEntry = z.infer<typeof ServerFileEntry>;

/**
 * `POST /plugins/files` (server token). The first part replaces the last list,
 * the next ones add to it.
 */
export const ServerFilesBody = z.object({
	files: z.array(ServerFileEntry).max(SERVER_FILES_MAX),
	/** Files left out, or still to come in a later part. */
	more: z.number().int().min(0),
	/** Missing is 0, the first part. */
	part: z
		.number()
		.int()
		.min(0)
		.max(SERVER_FILES_PARTS_MAX - 1)
		.optional(),
});
export type ServerFilesBody = z.infer<typeof ServerFilesBody>;

export const ServerFilesResponse = z.object({ ok: z.literal(true) });
export type ServerFilesResponse = z.infer<typeof ServerFilesResponse>;

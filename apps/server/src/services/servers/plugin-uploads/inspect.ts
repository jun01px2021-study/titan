// Looks into the files of a plugin upload (titantf/titan#1749): where each one
// goes, what each plugin says about itself and what it needs. Pure: no
// database, and no uploaded code ever runs.
import {
	PLUGIN_UPLOAD_MAX_BYTES,
	PLUGIN_UPLOAD_MAX_FILES,
	PLUGIN_UPLOAD_TEXT_MAX_BYTES,
	placeUpload,
} from "@hype/contracts/plugin-upload-paths";
import type {
	PluginUploadCheck,
	PluginUploadPlugin,
} from "@hype/contracts/staff-plugin-uploads";

import { readSmx, SmxError, type SmxInfo } from "./smx";
import { sha256Of } from "./storage";

const SMX_RE = /\.smx$/i;
const HEAD_BYTES = 4096;
const utf8 = new TextDecoder("utf-8", { fatal: true });

/** A file as it arrived: its name, or its path in the dropped folder. */
export interface SentFile {
	bytes: Uint8Array;
	name: string;
}

export interface ReadyFile {
	bytes: Uint8Array;
	path: string;
	sha256: string;
	size: number;
}

export interface Inspected {
	files: PluginUploadCheck["files"];
	needs: { file: string; info: SmxInfo }[];
	plugins: PluginUploadPlugin[];
	/** About the upload as a whole; each file has its own. */
	problems: string[];
	ready: ReadyFile[];
}

/** The text of a file; null when it is not plain UTF-8 text. */
function textOf(bytes: Uint8Array): string | null {
	try {
		const text = utf8.decode(bytes);
		return text.includes("\0") ? null : text;
	} catch {
		return null;
	}
}

type FileCheck = PluginUploadCheck["files"][number];

function inspectFile({ bytes, name }: SentFile): {
	info: SmxInfo | null;
	row: FileCheck;
} {
	const smx = SMX_RE.test(name);
	const text = smx ? null : textOf(bytes);
	const place = placeUpload(name, text?.slice(0, HEAD_BYTES));
	const row: FileCheck = { ...place, name, size: bytes.byteLength };
	const refused = (problem: string) => ({
		info: null,
		row: { ...row, problem },
	});
	if (!place.path) {
		return { info: null, row };
	}
	if (!smx) {
		if (bytes.byteLength > PLUGIN_UPLOAD_TEXT_MAX_BYTES) {
			return refused("This file is over 1 MB");
		}
		return text === null
			? refused("This is not a text file. Save it as UTF-8 text")
			: { info: null, row };
	}
	try {
		return { info: readSmx(bytes), row };
	} catch (error) {
		if (error instanceof SmxError) {
			return refused(error.message);
		}
		throw error;
	}
}

function wholeProblems(files: readonly SentFile[]): string[] {
	const total = files.reduce((sum, { bytes }) => sum + bytes.byteLength, 0);
	const problems: string[] = [];
	if (files.length === 0) {
		problems.push("Choose a file or a folder");
	}
	if (files.length > PLUGIN_UPLOAD_MAX_FILES) {
		problems.push(`An upload has at most ${PLUGIN_UPLOAD_MAX_FILES} files`);
	}
	if (total > PLUGIN_UPLOAD_MAX_BYTES) {
		problems.push("An upload is at most 8 MB together");
	}
	return problems;
}

export function inspectUpload(sent: readonly SentFile[]): Inspected {
	const out: Inspected = {
		files: [],
		needs: [],
		plugins: [],
		problems: wholeProblems(sent),
		ready: [],
	};
	if (out.problems.length > 0) {
		return out;
	}
	const taken = new Set<string>();
	for (const file of sent) {
		const { info, row } = inspectFile(file);
		const path = row.problem ? null : row.path;
		if (path && taken.has(path.toLowerCase())) {
			row.problem = "Another file of this upload goes to the same place";
		} else if (path) {
			taken.add(path.toLowerCase());
			out.ready.push({
				bytes: file.bytes,
				path,
				sha256: sha256Of(file.bytes),
				size: file.bytes.byteLength,
			});
			if (info) {
				const name = path.slice("plugins/".length);
				out.needs.push({ file: name, info });
				out.plugins.push({
					author: info.author.slice(0, 200),
					description: info.description,
					file: name,
					name: info.name.slice(0, 200),
					version: info.version.slice(0, 100),
				});
			}
		}
		out.files.push(row);
	}
	// Files without a plugin are fine (titantf/titan#1076): new gamedata, phrases
	// or settings for a plugin that is already there.
	if (out.ready.length === 0 && !out.files.some(({ problem }) => problem)) {
		out.problems.push("There is nothing for a server in this upload");
	}
	return out;
}

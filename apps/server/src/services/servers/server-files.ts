// The files each game server has besides its plugins (titantf/titan#1076).
// A server reports names, sizes and times once per map; staff see them on the
// server's Files tab, next to what the plugin uploads put there. Names of files
// with keys or passwords are dropped before anything is kept.
import { lockedReason } from "@hype/contracts/plugin-upload-locks";
import type {
	ServerFile,
	ServerFileList,
	ServerFileOrigin,
} from "@hype/contracts/staff-server-files";
import { isHiddenHostPath } from "@hype/contracts/staff-server-hosts";
import { GameServerModel, type mongoose, ServerFilesModel } from "@hype/db";
import {
	isListedServerFile,
	type PluginUploadManifest,
	type ServerFilesBody,
	serverFileRoot,
} from "@hype/game-contract";

import { notFound } from "../../lib/errors";
import { STAFF_PLACE_FIELDS, staffPlace } from "./format";
import { liveHostnames } from "./live-names";
import { manifestFor } from "./plugin-uploads/manifest";

type Id = mongoose.Types.ObjectId;
type Upload = PluginUploadManifest["uploads"][number];

interface FilesDoc {
	files: {
		changedAt: Date | null;
		languages: string[];
		path: string;
		size: number;
	}[];
	more: number;
	reportedAt: Date;
}

interface ServerRow {
	_id: Id;
	address: string;
	alias?: string | null;
	countryId?: string | null;
	flagId?: string | null;
	region?: string | null;
}

const TRANSLATED_RE = /^translations\/([^/]+)\/([^/]+)$/;

/**
 * POST /api/game/v1/plugins/files: the first part replaces the server's last
 * list, the next ones add to it.
 */
export async function recordServerFiles(
	serverId: Id,
	{ files, more, part = 0 }: ServerFilesBody,
	now = new Date()
): Promise<void> {
	const kept = files
		.filter(({ path }) => !isHiddenHostPath(path))
		.map(({ changed, languages, path, size }) => ({
			changedAt: changed > 0 ? new Date(changed * 1000) : null,
			languages: languages ?? [],
			path,
			size,
		}));
	if (part > 0) {
		await ServerFilesModel.updateOne(
			{ serverId },
			{ $push: { files: { $each: kept } }, $set: { more, reportedAt: now } }
		);
		return;
	}
	await ServerFilesModel.updateOne(
		{ serverId },
		{ $set: { files: kept, more, reportedAt: now } },
		{ upsert: true }
	);
}

/** Titan's releases and SourceMod manage the same names no upload may take. */
function originOf(path: string): ServerFileOrigin {
	const root = serverFileRoot(path);
	if (root === "cfg") {
		return path.toLowerCase().startsWith("cfg/titan") ? "titan" : "server";
	}
	return lockedReason(path) === null ? "server" : "titan";
}

function reportedRow(file: FilesDoc["files"][number]): ServerFile[] {
	const kind = serverFileRoot(file.path);
	return kind
		? [
				{
					changedAt: file.changedAt?.toISOString() ?? null,
					kind,
					languages: file.languages,
					origin: originOf(file.path),
					path: file.path,
					size: file.size,
					state: "here",
					upload: null,
				},
			]
		: [];
}

/** The row of an uploaded file: what the server has, else that it is missing. */
function uploadedRow(
	rows: ReadonlyMap<string, ServerFile>,
	file: Upload["files"][number],
	upload: { id: string; name: string }
): ServerFile | null {
	const kind = serverFileRoot(file.path);
	if (!kind) {
		return null; // A plugin: the plugin report has it.
	}
	const own = rows.get(file.path.toLowerCase());
	if (own) {
		const state = own.size === file.size ? "here" : "different";
		return { ...own, origin: "upload", state, upload };
	}
	// A phrases file of one language is listed on its main file.
	const [, language = "", name = ""] = TRANSLATED_RE.exec(file.path) ?? [];
	const main = rows.get(`translations/${name}`.toLowerCase());
	if (main?.languages.includes(language.toLowerCase())) {
		return { ...main, origin: "upload", upload: main.upload ?? upload };
	}
	return {
		changedAt: null,
		kind,
		languages: [],
		origin: "upload",
		path: file.path,
		size: file.size,
		state: "missing",
		upload,
	};
}

/** What the server has, with what the uploads should have put there. */
function rowsOf(doc: FilesDoc, uploads: readonly Upload[]): ServerFile[] {
	const rows = new Map(
		doc.files
			.flatMap(reportedRow)
			.map((row) => [row.path.toLowerCase(), row] as const)
	);
	for (const { files, id, name } of uploads) {
		for (const file of files) {
			const row = uploadedRow(rows, file, { id, name });
			// Only a whole list, and only of a file it would have, can say so.
			const unsure = doc.more > 0 || !isListedServerFile(file.path);
			if (row && !(row.state === "missing" && unsure)) {
				rows.set(row.path.toLowerCase(), row);
			}
		}
	}
	return [...rows.values()].sort((a, b) =>
		a.path.localeCompare(b.path, "en", { sensitivity: "base" })
	);
}

/** GET /api/servers/admin/plugins/:id/files. */
export async function serverFiles(id: string): Promise<ServerFileList> {
	const server = await GameServerModel.findById(id)
		.select(STAFF_PLACE_FIELDS)
		.lean<ServerRow>();
	if (!server) {
		throw notFound("Game server not found");
	}
	const [doc, names] = await Promise.all([
		ServerFilesModel.findOne({ serverId: server._id }).lean<FilesDoc>(),
		liveHostnames(),
	]);
	const uploads = doc ? (await manifestFor(server._id)).uploads : [];
	return {
		files: doc ? rowsOf(doc, uploads) : [],
		more: doc?.more ?? 0,
		reportedAt: doc?.reportedAt.toISOString() ?? null,
		server: {
			...staffPlace(server, names.get(String(server._id))),
			id: String(server._id),
		},
	};
}

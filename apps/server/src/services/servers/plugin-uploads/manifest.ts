// What a game server gets of the uploaded plugins (titantf/titan#1749): its
// own file list and files, and the plugins to load on a game mode's maps.
import { uploadPathProblem } from "@hype/contracts/plugin-upload-paths";
import {
	type mongoose,
	PluginUploadModel,
	type PluginUploadRow,
	PluginUploadServerModel,
	type PluginUploadServerRow,
	type PluginUploadVersionRow,
} from "@hype/db";
import type {
	ConfigsCurrentResponse,
	PluginUploadManifest,
} from "@hype/game-contract";

import { wantedVersion } from "./judge";
import { versionOf } from "./read";
import { uploadedFile } from "./storage";
import {
	type Ground,
	loadGround,
	modeOn,
	offOn,
	onModeMap,
	type UploadMode,
} from "./targets";

type Id = mongoose.Types.ObjectId;

const PLUGINS = "plugins/";
const SMX_RE = /\.smx$/i;

interface Placed {
	mode: UploadMode;
	upload: PluginUploadRow;
	version: PluginUploadVersionRow;
}

/** The uploads a server should have now, each with its version there. */
async function uploadsFor(serverId: Id, ground: Ground): Promise<Placed[]> {
	const [uploads, standings] = await Promise.all([
		PluginUploadModel.find({ live: true })
			.sort({ _id: 1 })
			.lean<PluginUploadRow[]>(),
		PluginUploadServerModel.find({ serverId }).lean<PluginUploadServerRow[]>(),
	]);
	const byUpload = new Map(standings.map((s) => [String(s.uploadId), s]));
	return uploads.flatMap((upload) => {
		const mode = modeOn(upload, String(serverId), ground);
		const standing = byUpload.get(String(upload._id)) ?? null;
		const version = versionOf(upload, wantedVersion(upload, standing));
		return mode && version ? [{ mode, upload, version }] : [];
	});
}

/**
 * Where a file goes on this server: a plugin that is switched off, or that
 * loads only on some maps, goes to `plugins/disabled/`.
 */
function placeOn(path: string, mode: UploadMode, off: ReadonlySet<string>) {
	if (!path.startsWith(PLUGINS)) {
		return path;
	}
	const file = path.slice(PLUGINS.length);
	return mode === "mode" || off.has(file.toLowerCase())
		? `${PLUGINS}disabled/${file}`
		: path;
}

/** GET /plugins/uploads. */
export async function manifestFor(serverId: Id): Promise<PluginUploadManifest> {
	const ground = await loadGround(serverId);
	const off = offOn(ground, String(serverId));
	const placed = await uploadsFor(serverId, ground);
	return {
		uploads: placed.map(({ mode, upload, version }) => ({
			files: version.files
				// A name Titan took over after the upload is not sent any more.
				.filter(({ path }) => uploadPathProblem(path) === null)
				.map(({ path, sha256, size }) => ({
					path: placeOn(path, mode, off),
					sha256,
					size,
				})),
			id: String(upload._id),
			name: upload.name,
			version: version.number,
		})),
	};
}

/** GET /plugins/uploads/files/:sha: a file of this server's own list, else null. */
export async function manifestFile(serverId: Id, sha256: string) {
	const { uploads } = await manifestFor(serverId);
	const mine = uploads.some(({ files }) =>
		files.some((file) => file.sha256 === sha256)
	);
	return mine ? uploadedFile(sha256) : null;
}

/**
 * Adds the plugins of this map's game mode to what the server loads now. A
 * plugin the map configs already switch on or off keeps their answer.
 */
export async function withModePlugins(
	serverId: Id,
	map: string,
	configs: ConfigsCurrentResponse
): Promise<ConfigsCurrentResponse> {
	const any = await PluginUploadModel.exists({
		live: true,
		"packIds.0": { $exists: true },
	});
	if (!any) {
		return configs;
	}
	const ground = await loadGround(serverId);
	const off = offOn(ground, String(serverId));
	const decided = new Set(
		configs.plugins.map(({ name }) => name.toLowerCase())
	);
	const placed = await uploadsFor(serverId, ground);
	const added = placed
		.filter(
			({ mode, upload }) =>
				mode === "mode" && onModeMap(upload, String(serverId), map, ground)
		)
		.flatMap(({ version }) => version.plugins.map(({ file }) => file))
		.filter((file) => !off.has(file.toLowerCase()))
		.map((file) => file.replace(SMX_RE, ""))
		.filter(
			(name) =>
				!(
					decided.has(name.toLowerCase()) ||
					decided.has(`disabled/${name.toLowerCase()}`)
				)
		)
		.map((name) => ({ name: `disabled/${name}`, on: true }));
	return added.length > 0
		? { ...configs, plugins: [...configs.plugins, ...added] }
		: configs;
}

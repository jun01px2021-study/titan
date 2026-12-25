// What staff see of the uploaded plugins (titantf/titan#1749): the list with
// the pickers' options, and one upload with its versions and servers.
import {
	PLUGIN_UPLOAD_STATES,
	type PluginUploadDetail,
	type PluginUploadList,
	type PluginUploadOptions,
	type PluginUploadServer,
	type PluginUploadSummary,
	type PluginUploadVersion,
} from "@hype/contracts/staff-plugin-uploads";
import {
	PluginUploadModel,
	type PluginUploadRow,
	PluginUploadServerModel,
	type PluginUploadServerRow,
	type PluginUploadVersionRow,
} from "@hype/db";

import { notFound } from "../../../lib/errors";
import { byPlace, staffPlace } from "../format";
import { liveHostnames } from "../live-names";
import { showStanding, wantedVersion } from "./judge";
import { type Ground, loadGround, modeOn, offOn, packsOf } from "./targets";

export const uploadGone = () => notFound("This plugin upload does not exist");

/** The version with this number, when it is still kept. */
export function versionOf(
	upload: PluginUploadRow,
	number: number | null
): PluginUploadVersionRow | undefined {
	return upload.versions.find((version) => version.number === number);
}

const versionRow = (version: PluginUploadVersionRow): PluginUploadVersion => ({
	at: version.at.toISOString(),
	author: version.author,
	files: version.files.map(({ path, size }) => ({ path, size })),
	name: version.name,
	number: version.number,
	plugins: version.plugins.map((plugin) => ({
		author: plugin.author,
		description: plugin.description,
		file: plugin.file,
		name: plugin.name,
		version: plugin.version,
	})),
	version: version.version,
});

function serverRows(
	upload: PluginUploadRow,
	standings: readonly PluginUploadServerRow[],
	ground: Ground,
	names: Map<string, string>
): PluginUploadServer[] {
	const byServer = new Map(standings.map((s) => [String(s.serverId), s]));
	const rows: PluginUploadServer[] = [];
	for (const server of ground.servers) {
		const id = String(server._id);
		const mode = upload.live ? modeOn(upload, id, ground) : null;
		const standing = byServer.get(id) ?? null;
		if (!mode && (standing?.installed ?? null) === null) {
			continue;
		}
		const version = versionOf(upload, wantedVersion(upload, standing));
		const off = offOn(ground, id);
		const { message, state, wants } = showStanding({
			mode,
			off:
				version?.plugins.some(({ file }) => off.has(file.toLowerCase())) ??
				false,
			standing,
			upload,
		});
		rows.push({
			...staffPlace(server, names.get(id)),
			id,
			message,
			modeOnly: mode === "mode",
			runs: standing?.runs ?? null,
			seenAt: standing?.seenAt?.toISOString() ?? null,
			state,
			wants,
			wentBack:
				state === "failed" && wants !== null && wants !== upload.current,
		});
	}
	return rows.sort(byPlace);
}

function summaryOf(
	upload: PluginUploadRow,
	servers: readonly PluginUploadServer[]
): PluginUploadSummary {
	const version = versionOf(upload, upload.current);
	const counts = Object.fromEntries(
		PLUGIN_UPLOAD_STATES.map((state) => [
			state,
			servers.filter((server) => server.state === state).length,
		])
	) as PluginUploadSummary["counts"];
	return {
		author: version?.author ?? "",
		counts,
		id: String(upload._id),
		name: upload.name,
		number: upload.current,
		plugins: version?.plugins.map(({ file }) => file) ?? [],
		removed: !upload.live,
		revision: upload.revision,
		sponsored: Boolean(upload.sponsor),
		targets: {
			packIds: upload.packIds.map(String),
			serverIds: upload.serverIds.map(String),
			templateIds: upload.templateIds.map(String),
		},
		updatedAt: upload.updatedAt.toISOString(),
		version: version?.version ?? "",
	};
}

function optionsOf(
	ground: Ground,
	names: Map<string, string>
): PluginUploadOptions {
	const ids = ground.servers.map(({ _id }) => String(_id));
	const known = new Set(ids);
	const packServers = new Map<string, string[]>();
	for (const id of ids) {
		for (const { _id } of packsOf(ground, id)) {
			const pack = String(_id);
			packServers.set(pack, [...(packServers.get(pack) ?? []), id]);
		}
	}
	const byName = (a: { name: string }, b: { name: string }) =>
		a.name.localeCompare(b.name, "en", { sensitivity: "base" });
	return {
		packs: ground.packs
			.map(({ _id, name }) => ({
				id: String(_id),
				name,
				serverIds: packServers.get(String(_id)) ?? [],
			}))
			.sort(byName),
		servers: ground.servers
			.map((server) => ({
				...staffPlace(server, names.get(String(server._id))),
				id: String(server._id),
			}))
			.sort(byPlace),
		templates: ground.templates
			.map(({ _id, name, serverIds }) => ({
				id: String(_id),
				name,
				serverIds: serverIds.map(String).filter((id) => known.has(id)),
			}))
			.sort(byName),
	};
}

export async function listUploads(): Promise<PluginUploadList> {
	const [uploads, standings, ground, names] = await Promise.all([
		PluginUploadModel.find().sort({ updatedAt: -1 }).lean<PluginUploadRow[]>(),
		PluginUploadServerModel.find().lean<PluginUploadServerRow[]>(),
		loadGround(),
		liveHostnames(),
	]);
	const byUpload = Map.groupBy(standings, ({ uploadId }) => String(uploadId));
	return {
		items: uploads.map((upload) =>
			summaryOf(
				upload,
				serverRows(
					upload,
					byUpload.get(String(upload._id)) ?? [],
					ground,
					names
				)
			)
		),
		options: optionsOf(ground, names),
	};
}

export async function readUpload(id: string): Promise<PluginUploadDetail> {
	const [upload, standings, ground, names] = await Promise.all([
		PluginUploadModel.findById(id).lean<PluginUploadRow>(),
		PluginUploadServerModel.find({ uploadId: id }).lean<
			PluginUploadServerRow[]
		>(),
		loadGround(),
		liveHostnames(),
	]);
	if (!upload) {
		throw uploadGone();
	}
	const servers = serverRows(upload, standings, ground, names);
	return {
		...summaryOf(upload, servers),
		servers,
		versions: upload.versions
			.map(versionRow)
			.sort((a, b) => b.number - a.number),
	};
}

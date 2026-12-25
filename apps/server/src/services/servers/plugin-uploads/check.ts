// The preview of a plugin upload (titantf/titan#1749): what the files are,
// which upload they belong to, what they replace and what may be missing.
// Saving runs the same check again on the same files, so the page cannot
// skip it. Stores nothing.
import type { PluginUploadCheck } from "@hype/contracts/staff-plugin-uploads";
import {
	type mongoose,
	PluginUploadModel,
	type PluginUploadRow,
	type PluginUploadSponsorRow,
	type PluginUploadVersionRow,
	ServerPluginsModel,
} from "@hype/db";

import type { Inspected } from "./inspect";
import { missingOf } from "./known";
import { versionOf } from "./read";
import type { ReportDoc } from "./targets";

type Session = mongoose.ClientSession;

export interface Checked {
	check: PluginUploadCheck;
	existing: PluginUploadRow | null;
	kept: PluginUploadVersionRow["files"];
}

const lower = (path: string) => path.toLowerCase();
const baseOf = (file: string) => lower(file.slice(file.lastIndexOf("/") + 1));

/** Running plugin files of every server, lowercase, with how many run each. */
async function runningPlugins() {
	const docs = await ServerPluginsModel.find()
		.select("plugins serverId")
		.lean<ReportDoc[]>();
	const out = new Map<string, number>();
	for (const doc of docs) {
		const files = new Set(
			(doc.plugins ?? [])
				.filter(({ status }) => status === "running")
				.map(({ file }) => baseOf(file))
		);
		for (const file of files) {
			out.set(file, (out.get(file) ?? 0) + 1);
		}
	}
	return out;
}

/** Live uploads that have one of these files in any kept version. */
function owners(paths: string[], session: Session | null) {
	return PluginUploadModel.find({ live: true, paths: { $in: paths } })
		.session(session)
		.lean<PluginUploadRow[]>();
}

/** Both staff's, or both of the same sponsor for the same server. */
export const sameSponsor = (
	a: PluginUploadSponsorRow | null | undefined,
	b: PluginUploadSponsorRow | null | undefined
): boolean =>
	a && b
		? String(a.serverId) === String(b.serverId) &&
			String(a.ownerId) === String(b.ownerId)
		: !(a || b);

function ownerProblems(
	paths: readonly string[],
	found: readonly PluginUploadRow[],
	existing: PluginUploadRow | null
): string[] {
	const others = found.filter(
		({ _id }) => String(_id) !== String(existing?._id)
	);
	return others.map((other) => {
		const shared = paths.find((path) => other.paths.includes(path)) ?? "";
		return `${shared} already belongs to the upload ${other.name}. Two uploads cannot share a file`;
	});
}

/** What a new upload is called: its first plugin, or else its first file. */
function nameOf({ plugins: [plugin], ready: [file] }: Inspected): string {
	return (
		plugin?.name ||
		plugin?.file ||
		(file?.path.slice(file.path.lastIndexOf("/") + 1) ?? "")
	);
}

/**
 * `sponsor` is set for a plugin of a sponsored server: it is only ever the next
 * version of that sponsor's own upload, and one of staff never is.
 */
export async function checkUpload(
	inspected: Inspected,
	keep: boolean,
	session: Session | null = null,
	sponsor: PluginUploadSponsorRow | null = null
): Promise<Checked> {
	const paths = inspected.ready.map(({ path }) => lower(path));
	const plugins = paths.filter((path) => path.startsWith("plugins/"));
	const [found, running] = await Promise.all([
		owners(paths, session),
		runningPlugins(),
	]);
	// The upload that has one of these plugins, or without a plugin one of these
	// files: this is its next version.
	const own = plugins.length > 0 ? plugins : paths;
	const existing =
		found.find(
			(upload) =>
				sameSponsor(upload.sponsor, sponsor) &&
				own.some((path) => upload.paths.includes(path))
		) ?? null;
	const current = existing ? versionOf(existing, existing.current) : undefined;
	const kept = keep
		? (current?.files ?? [])
				.filter(({ path }) => !paths.includes(lower(path)))
				.map(({ path, sha256, size }) => ({ path, sha256, size }))
		: [];
	const [first] = inspected.plugins;
	const keptPlugin = kept.some(({ path }) => path.startsWith("plugins/"));
	// Only new files for a plugin that stays: it is still that plugin's version.
	const about = first ?? (keptPlugin ? current : undefined);
	const problems = [
		...inspected.problems,
		...ownerProblems(paths, found, existing),
	];
	const bad = inspected.files.some(({ problem }) => problem !== null);
	return {
		check: {
			author: about?.author ?? "",
			existing:
				existing && current
					? {
							id: String(existing._id),
							name: existing.name,
							number: existing.current,
							revision: existing.revision,
							targets: {
								packIds: existing.packIds.map(String),
								serverIds: existing.serverIds.map(String),
								templateIds: existing.templateIds.map(String),
							},
							version: current.version,
						}
					: null,
			files: inspected.files,
			kept: kept.map(({ path, size }) => ({ path, size })),
			missing: missingOf(
				inspected.needs,
				[...inspected.ready, ...kept].map(({ path }) => path),
				new Set(running.keys())
			),
			name: existing?.name ?? nameOf(inspected),
			ok: problems.length === 0 && !bad,
			plugins: inspected.plugins,
			problems,
			replaces: existing
				? []
				: inspected.plugins.flatMap(({ file }) => {
						const count = running.get(lower(file)) ?? 0;
						return count > 0
							? [
									`${file} already runs on ${count} ${count === 1 ? "server" : "servers"}. This upload takes its place on the servers you pick; the old file comes back when you remove the upload.`,
								]
							: [];
					}),
			version: about?.version ?? "",
		},
		existing,
		kept,
	};
}

// Staff decide on the plugins sponsors uploaded (titantf/titan#672). Approved,
// a plugin becomes a plugin upload of staff (../plugin-uploads) with one
// target, the sponsored server; there is no second way to a server. The
// answer, that upload, the log row and the uploader's notification are one
// transaction, so a plugin is decided once and never saved twice.
import type {
	SponsoredPluginReview,
	SponsoredPluginReviewList,
	SponsoredPluginSource,
} from "@hype/contracts/sponsored-plugin-uploads";
import {
	GameServerModel,
	type mongoose,
	SponsoredPluginUploadModel,
	type SponsoredPluginUploadRow,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { notFound } from "../../../lib/errors";
import { logStaffAction, type StaffActor } from "../../admin/logs";
import { assertServersWithinScope } from "../../admin/server-scope";
import { notifyUser } from "../../workshop/common";
import { STAFF_PLACE_FIELDS, staffPlace } from "../format";
import { checkUpload } from "../plugin-uploads/check";
import { inspectUpload, type SentFile } from "../plugin-uploads/inspect";
import { saveUpload } from "../plugin-uploads/write";
import { type SponsoredPlaceRow, sponsoredServersOf } from "./access";
import { refusal, SPONSOR_ENDED } from "./map-shared";
import { retireSponsorPlugins } from "./plugin-retire";
import {
	dropPluginFiles,
	holdSponsor,
	plain,
	pluginRefusal,
	readPluginFile,
	SPONSORED_PLUGIN_DECIDED,
	SPONSORED_PLUGIN_NOTICE,
	sourceText,
	targetOf,
} from "./plugin-shared";

const OPEN_SHOWN = 100;
const DECIDED_SHOWN = 20;

const toReview = (
	row: SponsoredPluginUploadRow,
	server: SponsoredPlaceRow | undefined
): SponsoredPluginReview => ({
	author: row.author,
	createdAt: row.createdAt.toISOString(),
	decidedAt: row.decidedAt?.toISOString() ?? null,
	decidedBy: row.decidedBy?.name ?? "",
	files: row.files.map(({ kind, name, path, size }) => ({
		kind,
		name,
		path,
		size,
	})),
	id: String(row._id),
	name: row.name,
	plugins: row.plugins.map(({ author, description, file, name, version }) => ({
		author,
		description,
		file,
		name,
		version,
	})),
	reason: row.reason,
	server: server ? { ...staffPlace(server), id: String(server._id) } : null,
	state: row.state,
	uploadedBy: {
		name: row.uploader.name,
		role: row.uploader.role,
		steamId: row.uploader.steamId,
	},
	uploadId: row.pluginUploadId ? String(row.pluginUploadId) : null,
	version: row.version,
	warnings: row.warnings,
});

async function withServers(
	rows: readonly SponsoredPluginUploadRow[]
): Promise<SponsoredPluginReview[]> {
	const servers =
		rows.length === 0
			? []
			: await GameServerModel.find({
					_id: { $in: rows.map((row) => row.serverId) },
				})
					.select(STAFF_PLACE_FIELDS)
					.lean<SponsoredPlaceRow[]>();
	const byId = new Map(servers.map((server) => [String(server._id), server]));
	return rows.map((row) => toReview(row, byId.get(String(row.serverId))));
}

/** GET /admin/sponsored-plugins. */
export async function sponsoredPluginReviews(): Promise<SponsoredPluginReviewList> {
	const [open, decided] = await Promise.all([
		SponsoredPluginUploadModel.find({ state: "waiting" })
			.sort({ createdAt: 1 })
			.limit(OPEN_SHOWN)
			.lean<SponsoredPluginUploadRow[]>(),
		SponsoredPluginUploadModel.find({
			state: { $in: ["approved", "refused"] },
		})
			.sort({ decidedAt: -1 })
			.limit(DECIDED_SHOWN)
			.lean<SponsoredPluginUploadRow[]>(),
	]);
	return { items: await withServers([...open, ...decided]) };
}

const gone = () => notFound("This plugin is no longer in the list");

async function rowOf(id: string): Promise<SponsoredPluginUploadRow> {
	const row =
		await SponsoredPluginUploadModel.findById(
			id
		).lean<SponsoredPluginUploadRow>();
	if (!row) {
		throw gone();
	}
	return row;
}

const reviewOf = async (id: string): Promise<SponsoredPluginReview> => {
	const [review] = await withServers([await rowOf(id)]);
	if (!review) {
		throw gone();
	}
	return review;
};

const alreadyDecided = () =>
	pluginRefusal(
		SPONSORED_PLUGIN_DECIDED,
		"Somebody decided on this plugin, or withdrew it, already."
	);

const ended = () =>
	refusal(
		SPONSOR_ENDED,
		"This server is not sponsored by that owner any more. Refuse the plugin instead."
	);

/** One stored file, for staff who may touch the server it is for. */
async function fileAt(id: string, index: number, actor: StaffActor) {
	const row = await rowOf(id);
	const file = row.files[index];
	// The files of a refused plugin are deleted.
	if (!file || row.state === "refused") {
		throw notFound("This file is no longer stored");
	}
	await assertServersWithinScope(actor, [String(row.serverId)]);
	return { file, row };
}

/** GET /admin/sponsored-plugins/:id/source/:index: a .sp or .inc as text. */
export async function sponsoredPluginSource(
	id: string,
	index: number,
	actor: StaffActor
): Promise<SponsoredPluginSource> {
	const { file } = await fileAt(id, index, actor);
	if (file.kind !== "source") {
		throw notFound("This file is not source code");
	}
	return {
		name: file.name,
		text: sourceText(await readPluginFile(id, file)) ?? "",
	};
}

/** GET /admin/sponsored-plugins/:id/files/:index: any file, as it was sent. */
export async function sponsoredPluginFile(
	id: string,
	index: number,
	actor: StaffActor
): Promise<{ bytes: Uint8Array<ArrayBuffer>; name: string }> {
	const { file, row } = await fileAt(id, index, actor);
	const bytes = await readPluginFile(id, file);
	await logStaffAction(
		actor,
		`downloads ${file.name} of the plugin ${row.name}, uploaded by ${row.uploader.name}`,
		{ on: targetOf(String(row.serverId)) }
	);
	return { bytes, name: file.name };
}

type Answer = Pick<SponsoredPluginUploadRow, "state"> &
	Partial<
		Pick<
			SponsoredPluginUploadRow,
			"pluginUploadId" | "pluginUploadVersion" | "reason"
		>
	>;

/** Stores the answer, on a plugin that still waits only. */
async function decide(
	row: SponsoredPluginUploadRow,
	actor: StaffActor,
	answer: Answer,
	session: mongoose.ClientSession
): Promise<void> {
	const { modifiedCount } = await SponsoredPluginUploadModel.updateOne(
		{ _id: row._id, state: "waiting" },
		{
			$set: {
				decidedAt: new Date(),
				decidedBy: { id: String(actor.id), name: actor.name },
				...answer,
			},
		},
		{ session }
	);
	if (modifiedCount === 0) {
		throw alreadyDecided();
	}
}

const tellUploader = (
	row: SponsoredPluginUploadRow,
	title: string,
	message: string,
	session: mongoose.ClientSession
) =>
	notifyUser(
		row.uploader.id,
		{
			message,
			payload: { href: `/servers/sponsored/manage/${String(row.serverId)}` },
			title,
			type: SPONSORED_PLUGIN_NOTICE,
		},
		session
	);

/** The files for the server, each still the one that was checked. */
async function checkedFiles(row: SponsoredPluginUploadRow) {
	const out: SentFile[] = [];
	for (const file of row.files) {
		if (file.kind !== "source") {
			// biome-ignore lint/performance/noAwaitInLoops: one small file at a time keeps memory flat
			const bytes = await readPluginFile(String(row._id), file);
			out.push({ bytes, name: file.name });
		}
	}
	return out;
}

/**
 * Saves the plugin as an upload for its server alone: a new one, or the next
 * version of the one this sponsor has there. The rules of staff uploads run
 * again on the bytes, so a file locked since then is refused.
 */
async function saveForServer(
	row: SponsoredPluginUploadRow,
	actor: StaffActor
): Promise<void> {
	const sponsor = { ownerId: row.ownerId, serverId: row.serverId };
	const files = await checkedFiles(row);
	const { existing } = await checkUpload(
		inspectUpload(files),
		false,
		null,
		sponsor
	);
	await saveUpload(
		{
			files,
			keep: false,
			seen: existing
				? { id: String(existing._id), revision: existing.revision }
				: null,
			sponsor,
			targets: {
				packIds: [],
				serverIds: [String(row.serverId)],
				templateIds: [],
			},
		},
		(action, session) =>
			logStaffAction(
				actor,
				plain(`approves the plugin of ${row.uploader.name}: ${action}`),
				{ on: targetOf(String(row.serverId)), session }
			),
		({ serverIds }) => assertServersWithinScope(actor, serverIds),
		async (saved, session) => {
			await decide(
				row,
				actor,
				{
					pluginUploadId: saved.id,
					pluginUploadVersion: saved.version,
					state: "approved",
				},
				session
			);
			if (!(await holdSponsor(sponsor, session))) {
				throw ended();
			}
			await tellUploader(
				row,
				"Your plugin was approved",
				`${row.name} loads on your server at a map change in the next minutes.`,
				session
			);
		}
	);
}

/** POST /admin/sponsored-plugins/:id/approve. */
export async function approveSponsoredPlugin(
	id: string,
	actor: StaffActor
): Promise<SponsoredPluginReview> {
	const row = await rowOf(id);
	if (row.state !== "waiting") {
		throw alreadyDecided();
	}
	const serverId = String(row.serverId);
	await assertServersWithinScope(actor, [serverId]);
	// The owner whose panel it came from still has the server.
	const [access] = await sponsoredServersOf(
		{ id: String(row.ownerId), steamId: null },
		serverId
	);
	if (!access) {
		throw ended();
	}
	// What a sponsor before left behind does not hold a file name.
	await retireSponsorPlugins();
	try {
		await saveForServer(row, actor);
	} catch (error) {
		// Two answers at once: the second one hears that, not what it ran into.
		const waiting = await SponsoredPluginUploadModel.exists({
			_id: row._id,
			state: "waiting",
		});
		if (waiting) {
			throw error;
		}
		throw alreadyDecided();
	}
	return await reviewOf(id);
}

/** POST /admin/sponsored-plugins/:id/refuse. The uploader reads the reason. */
export async function refuseSponsoredPlugin(
	id: string,
	reason: string,
	actor: StaffActor
): Promise<SponsoredPluginReview> {
	const row = await rowOf(id);
	if (row.state !== "waiting") {
		throw alreadyDecided();
	}
	await assertServersWithinScope(actor, [String(row.serverId)]);
	await withTransaction(async (session) => {
		await decide(row, actor, { reason, state: "refused" }, session);
		await logStaffAction(
			actor,
			`refuses the plugin ${row.name} of ${row.uploader.name}: ${reason}`,
			{ on: targetOf(String(row.serverId)), session }
		);
		await tellUploader(
			row,
			"Your plugin was refused",
			`${row.name}: ${reason}`,
			session
		);
	});
	await dropPluginFiles(id, row.files).catch(() => null);
	return await reviewOf(id);
}

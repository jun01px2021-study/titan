// Going back to another version of an uploaded plugin, trying a failed one
// again, removing an upload and putting it back (titantf/titan#1749).
import { PluginUploadModel, type PluginUploadRow } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { badRequest, notFound } from "../../../lib/errors";
import { connectTarget } from "../format";
import type { LogSave } from "../templates/shared";
import { uploadGone, versionOf } from "./read";
import { loadGround, modeOn } from "./targets";
import {
	changeUpload,
	forgetFailures,
	type MayTouch,
	takenAs409,
	targetsText,
	touched,
	uploadAt,
} from "./write";

const removedFirst = () =>
	badRequest("This plugin was removed. Put it back first.");

/** One click back (or forward) to a kept version, on every server of the upload. */
export async function returnTo(
	id: string,
	{ revision, version }: { revision: number; version: number },
	log: LogSave,
	mayTouch: MayTouch
): Promise<void> {
	await withTransaction(async (session) => {
		const upload = await uploadAt(id, revision, session);
		if (!upload.live) {
			throw removedFirst();
		}
		if (!versionOf(upload, version)) {
			throw notFound("This version is no longer kept");
		}
		if (upload.current === version) {
			throw badRequest("This version is already the one in use");
		}
		await mayTouch(touched(await loadGround(), upload));
		await changeUpload(upload, { current: version }, session);
		await forgetFailures(upload, version, session);
		await log(
			`put the uploaded plugin ${upload.name} on version ${version} (was ${upload.current})`,
			session
		);
	});
}

/** Tries the picked version again on one server where it failed. */
export async function retryOn(
	id: string,
	serverId: string,
	log: LogSave,
	mayTouch: MayTouch
): Promise<void> {
	await withTransaction(async (session) => {
		const upload = await PluginUploadModel.findById(id)
			.session(session)
			.lean<PluginUploadRow>();
		if (!upload) {
			throw uploadGone();
		}
		const ground = await loadGround();
		const server = ground.servers.find(({ _id }) => String(_id) === serverId);
		if (!(upload.live && server && modeOn(upload, serverId, ground))) {
			throw notFound("This server does not get this plugin");
		}
		await mayTouch({ serverIds: [serverId], shared: false });
		await forgetFailures(
			{ _id: upload._id, serverId: server._id },
			upload.current,
			session
		);
		await log(
			`retried version ${upload.current} of the uploaded plugin ${upload.name} on ${connectTarget(server)}`,
			session
		);
	});
}

/**
 * Takes an upload off every server, or puts it back with the same version and
 * servers. The versions stay either way.
 */
export async function setLive(
	id: string,
	{ live, revision }: { live: boolean; revision: number },
	log: LogSave,
	mayTouch: MayTouch
): Promise<void> {
	await takenAs409(() =>
		withTransaction(async (session) => {
			const upload = await uploadAt(id, revision, session);
			if (upload.live === live) {
				throw badRequest(
					live ? "This plugin is not removed" : "This plugin is already removed"
				);
			}
			const ground = await loadGround();
			if (
				live &&
				upload.sponsor &&
				!modeOn(upload, String(upload.sponsor.serverId), ground)
			) {
				throw badRequest(
					"The sponsor of this plugin no longer has the server, so it cannot be put back."
				);
			}
			await mayTouch(touched(ground, upload));
			await changeUpload(upload, { live }, session);
			if (live) {
				await forgetFailures(upload, upload.current, session);
			}
			await log(
				`${live ? "put back" : "removed"} the uploaded plugin ${upload.name} (${targetsText(upload, ground)})`,
				session
			);
		})
	);
}

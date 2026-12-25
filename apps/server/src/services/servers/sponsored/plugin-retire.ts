// The plugins of a sponsor leave with the sponsor (titantf/titan#672). The
// servers stop getting such a plugin at once: `modeOn`
// (../plugin-uploads/targets) asks for the live owner each time. This closes
// the upload for good, with a staff log row and a notification, so a later
// owner does not find it on the server and its files are free again. Runs when
// staff change a sponsor (./admin), before an approval (./plugin-review) and
// every hour (jobs/pkg-support.ts). Safe to run again at any time.
import { PluginUploadModel, type PluginUploadRow } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { log } from "evlog";

import { errorMessage } from "../../../lib/errors";
import { logStaffAction } from "../../admin/logs";
import { notifyUser } from "../../workshop/common";
import { changeUpload } from "../plugin-uploads/write";
import { liveOwners } from "./live-rows";
import { SPONSORED_PLUGIN_NOTICE, targetOf } from "./plugin-shared";

const TITAN = { id: null, name: "Titan", steamId: null };

async function retire(
	upload: PluginUploadRow,
	{ ownerId, serverId }: NonNullable<PluginUploadRow["sponsor"]>
): Promise<void> {
	await withTransaction(async (session) => {
		await changeUpload(upload, { live: false }, session);
		await logStaffAction(
			TITAN,
			`removed the uploaded plugin ${upload.name}: its sponsor no longer has the server`,
			{ on: targetOf(String(serverId)), session }
		);
		await notifyUser(
			String(ownerId),
			{
				message: `${upload.name}: you no longer sponsor that server.`,
				payload: { href: "/servers/sponsored" },
				title: "Your plugin left the server",
				type: SPONSORED_PLUGIN_NOTICE,
			},
			session
		);
	});
}

/** How many plugins were taken off; `serverId` looks at that server only. */
export async function retireSponsorPlugins(serverId?: string): Promise<number> {
	const uploads = await PluginUploadModel.find({
		live: true,
		"sponsor.serverId": serverId ?? { $exists: true },
	}).lean<PluginUploadRow[]>();
	if (uploads.length === 0) {
		return 0;
	}
	const owners = await liveOwners(serverId);
	let retired = 0;
	for (const upload of uploads) {
		const { sponsor } = upload;
		if (
			!sponsor ||
			owners.get(String(sponsor.serverId)) === String(sponsor.ownerId)
		) {
			continue;
		}
		try {
			// biome-ignore lint/performance/noAwaitInLoops: a handful of plugins, one transaction each
			await retire(upload, sponsor);
			retired += 1;
		} catch (error) {
			// No server gets it meanwhile, and the next hour tries again.
			log.error({
				action: "sponsored-plugins",
				error: errorMessage(error),
				message: "the plugin of a former sponsor was not closed",
				uploadId: String(upload._id),
			});
		}
	}
	return retired;
}

/** After staff changed a sponsor: that change stands even when this fails. */
export async function retireAfterChange(serverId: string): Promise<void> {
	try {
		await retireSponsorPlugins(serverId);
	} catch (error) {
		log.error({
			action: "sponsored-plugins",
			error: errorMessage(error),
			message: "the plugins of a former sponsor were not looked at",
			serverId,
		});
	}
}

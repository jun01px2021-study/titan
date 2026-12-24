// The forum's staff settings (#451). One row (`forum_settings`), changed by an
// admin on the Archived list of /admin/forum; the default applies until then.
import {
	FORUM_ARCHIVE,
	type ForumSettings,
	type ForumSettingsInput,
	type ForumSettingsResponse,
} from "@hype/contracts/forum-archive";
import {
	FORUM_SETTINGS_KEY,
	ForumSettingsModel,
	type mongoose,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction, type StaffActor } from "../admin/logs";

const readRow = (session?: mongoose.ClientSession) =>
	ForumSettingsModel.findOne({ key: FORUM_SETTINGS_KEY })
		.session(session ?? null)
		.lean<Partial<ForumSettings> & { updatedAt?: Date | null }>();

/** Days without a reply before a thread is archived on its own (0: never). */
export async function forumArchiveDays(
	session?: mongoose.ClientSession
): Promise<number> {
	return (await readRow(session))?.archiveDays ?? FORUM_ARCHIVE.defaultDays;
}

/** GET /api/forum/staff/settings */
export async function forumSettingsView(): Promise<ForumSettingsResponse> {
	const row = await readRow();
	return {
		archiveDays: row?.archiveDays ?? FORUM_ARCHIVE.defaultDays,
		updatedAt: row?.updatedAt?.toISOString() ?? null,
	};
}

/** PUT /api/forum/staff/settings (admin, logged with the reason). */
export async function saveForumSettings(
	actor: StaffActor,
	input: ForumSettingsInput
): Promise<ForumSettingsResponse> {
	await withTransaction(async (session) => {
		const before = await forumArchiveDays(session);
		await ForumSettingsModel.updateOne(
			{ key: FORUM_SETTINGS_KEY },
			{ $set: { archiveDays: input.archiveDays, updatedBy: actor.id } },
			{ session, upsert: true }
		);
		await logStaffAction(
			actor,
			`changed the forum archive age from ${before} to ${input.archiveDays} days: ${input.reason}`,
			{ session }
		);
	});
	return await forumSettingsView();
}

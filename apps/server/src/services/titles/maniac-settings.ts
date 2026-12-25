// The numbers behind the Maniac titles (#779). One row (`maniac_settings`),
// changed by admins in the staff console; the defaults apply until then, with
// the titles switched off.
import {
	MANIAC_DEFAULTS,
	type ManiacSettings,
	type ManiacSettingsInput,
} from "@hype/contracts/maniac";
import {
	MANIAC_SETTINGS_KEY,
	ManiacSettingsModel,
	type mongoose,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction, type StaffActor } from "../admin/logs";

const NAMES = Object.keys(MANIAC_DEFAULTS) as (keyof ManiacSettings)[];

/** Only the numbers of `from`, without its other fields. */
const pick = (from: ManiacSettings): ManiacSettings => ({
	enabled: from.enabled,
	graceDays: from.graceDays,
	minHolders: from.minHolders,
	minMinutesPerDay: from.minMinutesPerDay,
	topPlayers: from.topPlayers,
	windowDays: from.windowDays,
});

/** The numbers in force, and when they were saved (null: never). */
export async function maniacSettings(
	session?: mongoose.ClientSession
): Promise<{ settings: ManiacSettings; updatedAt: Date | null }> {
	const row = await ManiacSettingsModel.findOne({ key: MANIAC_SETTINGS_KEY })
		.session(session ?? null)
		.lean<Partial<ManiacSettings> & { updatedAt?: Date | null }>();
	return {
		settings: pick({ ...MANIAC_DEFAULTS, ...row }),
		updatedAt: row?.updatedAt ?? null,
	};
}

/** Saves the numbers and logs what changed, with the reason. */
export async function saveManiacSettings(
	actor: StaffActor,
	input: ManiacSettingsInput
): Promise<void> {
	const next = pick(input);
	await withTransaction(async (session) => {
		const { settings: before } = await maniacSettings(session);
		await ManiacSettingsModel.updateOne(
			{ key: MANIAC_SETTINGS_KEY },
			{ $set: { ...next, updatedBy: actor.id } },
			{ session, upsert: true }
		);
		const changes = NAMES.filter((name) => before[name] !== next[name]).map(
			(name) => `${name} ${before[name]} to ${next[name]}`
		);
		await logStaffAction(
			actor,
			`saved the Maniac title numbers (${changes.join(", ") || "no change"}): ${input.reason}`,
			{ session }
		);
	});
}

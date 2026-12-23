// The hire fee (#1758). One row (`hire_settings`), changed by root in the
// staff console; the default applies until then. A job keeps the fee both
// players agreed to, so a change only counts for jobs asked after it.
import {
	HIRE_LIMITS,
	type HireSettings,
	type HireSettingsInput,
	type HireSettingsResponse,
} from "@hype/contracts/hire";
import { HIRE_SETTINGS_KEY, HireSettingsModel, type mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction, type StaffActor } from "../admin/logs";

const readRow = (session?: mongoose.ClientSession) =>
	HireSettingsModel.findOne({ key: HIRE_SETTINGS_KEY })
		.session(session ?? null)
		.lean<Partial<HireSettings> & { updatedAt?: Date | null }>();

/** Percent of the target's earnings the site keeps, for a new job. */
export async function hireFeePercent(
	session?: mongoose.ClientSession
): Promise<number> {
	return (await readRow(session))?.feePercent ?? HIRE_LIMITS.defaultFeePercent;
}

/** GET /api/hire/admin/settings */
export async function hireSettingsView(): Promise<HireSettingsResponse> {
	const row = await readRow();
	return {
		feePercent: row?.feePercent ?? HIRE_LIMITS.defaultFeePercent,
		updatedAt: row?.updatedAt?.toISOString() ?? null,
	};
}

/** PUT /api/hire/admin/settings (root, logged with the reason). */
export async function saveHireSettings(
	actor: StaffActor,
	input: HireSettingsInput
): Promise<HireSettingsResponse> {
	await withTransaction(async (session) => {
		const before = await hireFeePercent(session);
		await HireSettingsModel.updateOne(
			{ key: HIRE_SETTINGS_KEY },
			{ $set: { feePercent: input.feePercent, updatedBy: actor.id } },
			{ session, upsert: true }
		);
		await logStaffAction(
			actor,
			`changed the hire fee from ${before}% to ${input.feePercent}%: ${input.reason}`,
			{ session }
		);
	});
	return await hireSettingsView();
}

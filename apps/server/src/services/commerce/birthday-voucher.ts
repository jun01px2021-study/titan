// The staff setting of the yearly birthday gift from titan.tf (#222): a shop
// voucher. The default of `@hype/contracts/birthday-voucher-limits` applies
// until root saves it. Who gets it and when: ../birthday-gifts/titan-gift.ts.
import type {
	BirthdayVoucherInput,
	BirthdayVoucherSettings,
} from "@hype/contracts/birthday-voucher";
import {
	BIRTHDAY_VOUCHER_DEFAULT,
	type BirthdayVoucherRule,
} from "@hype/contracts/birthday-voucher-limits";
import {
	BIRTHDAY_VOUCHER_SETTINGS_KEY,
	BirthdayVoucherSettingsModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction, type StaffActor } from "../admin/logs";
import type { ClientSession } from "./types";

type SettingsRow = BirthdayVoucherRule & { updatedAt?: Date | null };

const readRow = (session: ClientSession | null) =>
	BirthdayVoucherSettingsModel.findOne({ key: BIRTHDAY_VOUCHER_SETTINGS_KEY })
		.session(session)
		.lean<SettingsRow>();

const ruleOf = (row: SettingsRow | null): BirthdayVoucherRule => {
	const { enabled, kind, validDays, value } = row ?? BIRTHDAY_VOUCHER_DEFAULT;
	return { enabled, kind, validDays, value };
};

/** "10% off" or "$1.00 off". */
export const birthdayVoucherOff = ({
	kind,
	value,
}: Pick<BirthdayVoucherRule, "kind" | "value">): string =>
	kind === "percent" ? `${value}% off` : `$${(value / 100).toFixed(2)} off`;

const inWords = (rule: BirthdayVoucherRule) =>
	rule.enabled
		? `${birthdayVoucherOff(rule)} for ${rule.validDays} days`
		: "off";

/** GET /api/commerce/admin/vouchers/birthday */
export async function getBirthdayVoucher(): Promise<BirthdayVoucherSettings> {
	const row = await readRow(null);
	return { ...ruleOf(row), updatedAt: row?.updatedAt?.toISOString() ?? null };
}

/**
 * PUT /api/commerce/admin/vouchers/birthday (root, logged with the reason).
 * Vouchers already given stay as they are.
 */
export async function saveBirthdayVoucher(
	{ reason, ...rule }: BirthdayVoucherInput,
	actor: StaffActor
): Promise<BirthdayVoucherSettings> {
	await withTransaction(async (session) => {
		const before = ruleOf(await readRow(session));
		await BirthdayVoucherSettingsModel.updateOne(
			{ key: BIRTHDAY_VOUCHER_SETTINGS_KEY },
			{ $set: { ...rule, updatedBy: actor.id } },
			{ session, upsert: true }
		);
		await logStaffAction(
			actor,
			`changed the birthday gift from titan.tf (${inWords(before)} -> ${inWords(rule)}): ${reason}`,
			{ session }
		);
	});
	return await getBirthdayVoucher();
}

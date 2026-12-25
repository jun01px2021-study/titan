// The owner changes which role may use a staff feature (#498,
// /admin/staff/access). One transaction: the new role and its line in the
// staff log with the old and the new one, which Undo there takes back.
import { hasRole, type Role } from "@hype/auth";
import {
	accessRole,
	isStaffAccessKey,
	isStaffAccessRole,
	type StaffAccessChange,
} from "@hype/contracts/staff-access";
import { STAFF_ACCESS_TEXT } from "@hype/contracts/staff-access-text";
import { StaffAccessModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { clearStaffAccessCache, savedFrom } from "../core/staff-access";
import { AdminError } from "./errors";
import { logStaffAction, type StaffActor } from "./logs";

const ROLE_NAMES = {
	admin: "admin",
	mod: "moderator",
	root: "owner",
} as const;

export const ownerOnly = () =>
	new AdminError(403, "FORBIDDEN", "Only an owner can change access.");

/**
 * Save the lowest role of a feature. Owners only, whatever route or undo it
 * came from; an owner passes every role check, so no value locks them out.
 */
export async function saveStaffAccess(
	actor: StaffActor & { role: Role },
	key: string,
	role: string,
	reason: string
): Promise<StaffAccessChange> {
	if (!hasRole(actor.role, "root")) {
		throw ownerOnly();
	}
	if (!(isStaffAccessKey(key) && isStaffAccessRole(role))) {
		throw new AdminError(404, "NOT_FOUND", "This access can't be changed.");
	}
	await withTransaction(async (session) => {
		const row = await StaffAccessModel.findOne(
			{ key },
			{ key: 1, role: 1 },
			{ session }
		).lean<{ key: string; role: string }>();
		const before = accessRole(key, savedFrom(row ? [row] : []));
		if (before === role) {
			throw new AdminError(409, "NO_CHANGE", "It is already set to this role.");
		}
		await StaffAccessModel.updateOne(
			{ key },
			{ $set: { role, updatedAt: new Date(), updatedBy: actor.id } },
			{ session, upsert: true }
		);
		await logStaffAction(
			actor,
			`changed the lowest role for ${STAFF_ACCESS_TEXT[key].label} from ${ROLE_NAMES[before]} to ${ROLE_NAMES[role]} reason: ${reason}`,
			{
				on: {
					target: `access:${key}`,
					undo: { key, kind: "access", role: before },
				},
				session,
			}
		);
	});
	clearStaffAccessCache();
	return { key, role };
}

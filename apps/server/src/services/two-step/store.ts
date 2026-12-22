// What an account has set up, and the small writes around it. The checks are
// in ./checks.ts, passkeys in ./passkeys.ts.
import type { ConfirmMethod } from "@hype/contracts/two-step";
import {
	DeviceSessionModel,
	type mongoose,
	SessionModel,
	TwoStepChallengeModel,
	TwoStepModel,
	TwoStepProofModel,
} from "@hype/db";

import { ENV } from "../../env.server";
import { hashRecoveryCode, newRecoveryCodes } from "./secrets";

export interface StoredPasskey {
	_id: mongoose.Types.ObjectId;
	backedUp: boolean;
	counter: number;
	createdAt: Date;
	credentialId: string;
	lastUsedAt: Date | null;
	name: string;
	publicKey: string;
	transports: string[];
}

export interface StoredTwoStep {
	app: { enabledAt: Date; lastStep: number; secretEnc: string } | null;
	failures: number;
	lockedUntil: Date | null;
	passkeys: StoredPasskey[];
	pendingApp: { createdAt: Date; secretEnc: string } | null;
	recoveryCodes: { hash: string; usedAt: Date | null }[];
	recoveryMadeAt: Date | null;
	resetAt: Date | null;
}

export const loadTwoStep = (userId: string): Promise<StoredTwoStep | null> =>
	TwoStepModel.findOne({ userId }).lean<StoredTwoStep>().exec();

/** An authenticator app or at least one passkey. */
export const hasMethod = (row: StoredTwoStep | null): boolean =>
	Boolean(row?.app) || (row?.passkeys?.length ?? 0) > 0;

/** How many second steps are set up; the recovery codes do not count. */
export const methodCount = (row: StoredTwoStep | null): number =>
	(row?.app ? 1 : 0) + (row?.passkeys?.length ?? 0);

export const recoveryLeft = (row: StoredTwoStep | null): number =>
	(row?.recoveryCodes ?? []).filter((code) => !code.usedAt).length;

/** What the account can confirm with right now. */
export function confirmMethodsOf(row: StoredTwoStep | null): ConfirmMethod[] {
	if (!hasMethod(row)) {
		return [];
	}
	return [
		...(row?.app ? (["app"] as const) : []),
		...(row?.passkeys?.length ? (["passkey"] as const) : []),
		...(recoveryLeft(row) > 0 ? (["recovery"] as const) : []),
	];
}

/** Create the account's row when it is missing. */
export async function ensureTwoStep(userId: string): Promise<void> {
	await TwoStepModel.updateOne(
		{ userId },
		{ $setOnInsert: { userId } },
		{ upsert: true }
	);
}

/** New recovery codes: the old ones stop working. Shown once, stored hashed. */
export async function makeRecoveryCodes(
	userId: string,
	{ now = new Date(), onlyFirst = false } = {}
): Promise<string[] | null> {
	const codes = newRecoveryCodes();
	const result = await TwoStepModel.updateOne(
		{ userId, ...(onlyFirst ? { recoveryMadeAt: null } : {}) },
		{
			$set: {
				recoveryCodes: codes.map((code) => ({
					hash: hashRecoveryCode(code, userId, ENV.BETTER_AUTH_SECRET),
					usedAt: null,
				})),
				recoveryMadeAt: now,
			},
		}
	);
	return result.modifiedCount === 1 ? codes : null;
}

const NOTHING_SET_UP = {
	app: null,
	failures: 0,
	lockedUntil: null,
	passkeys: [],
	pendingApp: null,
	recoveryCodes: [],
	recoveryMadeAt: null,
} as const;

/**
 * Forget the account's second step after its last method was removed. Guarded:
 * a method added in the meantime keeps everything.
 */
export async function clearIfNoMethod(userId: string): Promise<boolean> {
	const result = await TwoStepModel.updateOne(
		{ app: null, "passkeys.0": { $exists: false }, userId },
		{ $set: NOTHING_SET_UP }
	);
	if (result.matchedCount !== 1) {
		return false;
	}
	// A later setup starts clean: no session keeps a check of the old method.
	await TwoStepProofModel.deleteMany({ userId });
	return true;
}

/**
 * Lost device: clear every method and sign the account out everywhere. The
 * person signs in with Steam again and must set up a new second step before
 * any admin page opens (`resetAt` takes away what is left of the notice).
 */
export async function resetTwoStep(
	userId: string,
	now = new Date()
): Promise<{ sessions: number }> {
	await TwoStepModel.updateOne(
		{ userId },
		{ $set: { ...NOTHING_SET_UP, resetAt: now } },
		{ upsert: true }
	);
	const [sessions] = await Promise.all([
		SessionModel.deleteMany({ userId }),
		DeviceSessionModel.deleteMany({ userId }),
		TwoStepProofModel.deleteMany({ userId }),
		TwoStepChallengeModel.deleteMany({ userId }),
	]);
	return { sessions: sessions.deletedCount };
}

/** Which of these accounts have a second step (the Team page). */
export async function withTwoStep(
	userIds: readonly (mongoose.Types.ObjectId | string)[]
): Promise<Set<string>> {
	const rows = await TwoStepModel.find(
		{
			$or: [
				{ "app.secretEnc": { $exists: true } },
				{ "passkeys.0": { $exists: true } },
			],
			userId: { $in: userIds },
		},
		{ userId: 1 }
	).lean<{ userId: mongoose.Types.ObjectId }[]>();
	return new Set(rows.map((row) => String(row.userId)));
}

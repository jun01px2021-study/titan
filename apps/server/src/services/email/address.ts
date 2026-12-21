// A player's email delivery state (Settings → General → Email): confirming
// the contact address with a 6-digit code, and turning mail categories off.
// Only the exact address that was confirmed gets mail; editing the contact
// email in Settings makes it unconfirmed again.
import { randomInt } from "node:crypto";

import type {
	EmailStatus,
	UpdateEmailPrefsRequest,
} from "@hype/contracts/email-prefs";
import { EmailAddressModel, ProfileModel } from "@hype/db";

import { ENV } from "../../env.server";
import { HttpError } from "../../lib/errors";
import { emailSendingEnabled } from "./config";
import { enqueueEmail, isEmailAddress, normalizeAddress } from "./outbox";
import { emailSwitches, setEmailSwitches } from "./prefs";
import { codeHash, codeMatches } from "./tokens";

export const CODE_TTL_MINUTES = 15;
const CODE_MAX_ATTEMPTS = 5;
/** A new code at most this often (the rate limiter is the per-hour cap). */
const CODE_RESEND_MS = 60_000;

export type { EmailStatus } from "@hype/contracts/email-prefs";

interface AddressState {
	address?: string;
	codeExpiresAt?: Date | null;
	codeSentAt?: Date | null;
	optIn?: string[];
	optOut?: string[];
	verifiedAt?: Date | null;
}

async function contactEmail(userId: string): Promise<string> {
	const profile = await ProfileModel.findOne({ userId })
		.select({ contactEmail: 1 })
		.lean<{ contactEmail?: string }>();
	if (!profile) {
		throw new HttpError(404, "PROFILE_NOT_FOUND", "Profile not found");
	}
	return normalizeAddress(profile.contactEmail ?? "");
}

const loadState = (userId: string) =>
	EmailAddressModel.findOne({ userId }).lean<AddressState>();

export async function emailStatus(userId: string): Promise<EmailStatus> {
	const [address, state] = await Promise.all([
		contactEmail(userId),
		loadState(userId),
	]);
	const sameAddress = Boolean(address) && state?.address === address;
	return {
		address,
		...emailSwitches(state),
		codePending:
			sameAddress &&
			!state?.verifiedAt &&
			(state?.codeExpiresAt?.getTime() ?? 0) > Date.now(),
		sendingEnabled: emailSendingEnabled(),
		verified: sameAddress && Boolean(state?.verifiedAt),
	};
}

/** Email a fresh code to the current contact address. */
export async function sendVerificationCode(userId: string): Promise<void> {
	if (!emailSendingEnabled()) {
		throw new HttpError(503, "EMAIL_DISABLED", "Email is not available");
	}
	const address = await contactEmail(userId);
	if (!isEmailAddress(address)) {
		throw new HttpError(
			400,
			"NO_EMAIL",
			"Add your email address in Settings first"
		);
	}
	const state = await loadState(userId);
	if (state?.address === address && state.verifiedAt) {
		throw new HttpError(409, "ALREADY_VERIFIED", "This email is confirmed");
	}
	const now = Date.now();
	if (
		state?.address === address &&
		state.codeSentAt &&
		now - state.codeSentAt.getTime() < CODE_RESEND_MS
	) {
		throw new HttpError(
			429,
			"CODE_RECENT",
			"A code was just sent. Wait a minute before asking for another."
		);
	}
	const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
	await EmailAddressModel.updateOne(
		{ userId },
		{
			$set: {
				address,
				codeAttempts: 0,
				codeExpiresAt: new Date(now + CODE_TTL_MINUTES * 60_000),
				codeHash: codeHash(ENV.BETTER_AUTH_SECRET, userId, address, code),
				codeSentAt: new Date(now),
				verifiedAt: null,
			},
			$setOnInsert: { optOut: [] },
		},
		{ upsert: true }
	);
	const result = await enqueueEmail({
		data: { code, expiresInMinutes: CODE_TTL_MINUTES },
		idempotencyKey: `verify-address:${userId}:${now}`,
		kind: "verify-address",
		to: address,
		userId,
	});
	if (result.status === "skipped") {
		throw new HttpError(503, "EMAIL_DISABLED", "Email is not available");
	}
}

/** Check a code; on a match the current contact address is confirmed. */
export async function confirmVerificationCode(
	userId: string,
	code: string
): Promise<void> {
	const address = await contactEmail(userId);
	const state = await EmailAddressModel.findOne({ userId })
		.select("+codeHash")
		.lean<AddressState & { codeAttempts?: number; codeHash?: string }>();
	const live =
		state?.address === address &&
		state.codeHash &&
		(state.codeExpiresAt?.getTime() ?? 0) > Date.now() &&
		(state.codeAttempts ?? 0) < CODE_MAX_ATTEMPTS;
	if (!(live && state?.codeHash)) {
		throw new HttpError(
			400,
			"CODE_EXPIRED",
			"This code expired. Ask for a new one."
		);
	}
	const candidate = codeHash(ENV.BETTER_AUTH_SECRET, userId, address, code);
	if (!codeMatches(state.codeHash, candidate)) {
		await EmailAddressModel.updateOne(
			{ userId },
			{ $inc: { codeAttempts: 1 } }
		);
		throw new HttpError(400, "CODE_WRONG", "That code is not right");
	}
	await EmailAddressModel.updateOne(
		{ address, userId },
		{
			$set: {
				codeAttempts: 0,
				codeExpiresAt: null,
				codeHash: null,
				verifiedAt: new Date(),
			},
		}
	);
}

/** Turn mail groups and notification categories on or off. */
export async function updateEmailCategories(
	userId: string,
	changes: UpdateEmailPrefsRequest
): Promise<void> {
	const { topics, ...categories } = changes;
	await setEmailSwitches(userId, { ...categories, ...topics });
}

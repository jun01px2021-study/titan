// When a session last passed the check, and the one-time pass of an action
// that always asks. Kept per session, so a second device is asked itself.
import { TWO_STEP_SESSION_DAYS } from "@hype/contracts/two-step";
import { TwoStepProofModel } from "@hype/db";

/** A check made for one action opens it for this long, once. */
const ONCE_MS = 5 * 60_000;
const DAY_MS = 86_400_000;

export interface SessionProof {
	confirmedAt: Date;
	expiresAt: Date;
}

/** The session's check, or null when there is none or it has run out. */
export async function loadProof(
	sessionId: string,
	userId: string,
	now = new Date()
): Promise<SessionProof | null> {
	return await TwoStepProofModel.findOne(
		{ expiresAt: { $gt: now }, sessionId, userId },
		{ confirmedAt: 1, expiresAt: 1 }
	).lean<SessionProof>();
}

export async function recordProof(
	who: { sessionId: string; userId: string },
	action: string | null,
	now = new Date()
): Promise<void> {
	await TwoStepProofModel.updateOne(
		{ sessionId: who.sessionId },
		{
			$set: {
				confirmedAt: now,
				expiresAt: new Date(now.getTime() + TWO_STEP_SESSION_DAYS * DAY_MS),
				once: action
					? { action, expiresAt: new Date(now.getTime() + ONCE_MS) }
					: null,
				userId: who.userId,
			},
		},
		{ upsert: true }
	);
}

/** Use up the pass made for `action`; false when there is none. */
export async function takeOnce(
	sessionId: string,
	action: string,
	now = new Date()
): Promise<boolean> {
	const result = await TwoStepProofModel.updateOne(
		{
			"once.action": action,
			"once.expiresAt": { $gt: now },
			sessionId,
		},
		{ $set: { once: null } }
	);
	return result.modifiedCount === 1;
}

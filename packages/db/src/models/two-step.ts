// Two-step sign-in of staff accounts (#484, apps/server/src/services/two-step).
// - TwoStep: what an account has set up. The authenticator secret is encrypted
//   (AES-256-GCM, bound to the user id), recovery codes are keyed hashes.
// - TwoStepProof: when a session last passed the check.
// - TwoStepChallenge: a passkey prompt that is waiting for its answer.
// - TwoStepPolicy: one row, written by scripts/two-step.ts only. Without it
//   nothing is asked of anybody.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const appSchema = new Schema(
	{
		enabledAt: { required: true, type: Date },
		/** The time step of the last accepted code: no code works twice. */
		lastStep: { default: 0, type: Number },
		secretEnc: { required: true, type: String },
	},
	{ _id: false }
);

const pendingAppSchema = new Schema(
	{
		createdAt: { required: true, type: Date },
		secretEnc: { required: true, type: String },
	},
	{ _id: false }
);

const passkeySchema = new Schema({
	backedUp: { default: false, type: Boolean },
	counter: { default: 0, type: Number },
	createdAt: { required: true, type: Date },
	/** Base64url, as the browser sends it. */
	credentialId: { required: true, type: String },
	lastUsedAt: { default: null, type: Date },
	name: { required: true, type: String },
	/** COSE public key, base64url. */
	publicKey: { required: true, type: String },
	transports: { default: [], type: [String] },
});

const recoveryCodeSchema = new Schema(
	{
		hash: { required: true, type: String },
		usedAt: { default: null, type: Date },
	},
	{ _id: false }
);

const twoStepSchema = new Schema(
	{
		app: { default: null, type: appSchema },
		/** Checks since the last right one; counted before the code is read. */
		failures: { default: 0, type: Number },
		lockedUntil: { default: null, type: Date },
		/** When an owner role was last taken away: see `ownerLately` in store.ts. */
		ownerSteppedDownAt: { default: null, type: Date },
		passkeys: { default: [], type: [passkeySchema] },
		pendingApp: { default: null, type: pendingAppSchema },
		recoveryCodes: { default: [], type: [recoveryCodeSchema] },
		recoveryMadeAt: { default: null, type: Date },
		/** Set when an owner (or the server script) cleared every method. */
		resetAt: { default: null, type: Date },
		/**
		 * Until when a first method may be added once the notice is over: from a
		 * new staff role, a reset, or the person's own removal of the last one.
		 */
		setupAllowedUntil: { default: null, type: Date },
		userId: { ref: "User", required: true, type: ObjectId, unique: true },
	},
	{ collection: "two_step", timestamps: true }
);
// One passkey belongs to one account.
twoStepSchema.index(
	{ "passkeys.credentialId": 1 },
	{
		partialFilterExpression: { "passkeys.credentialId": { $type: "string" } },
		unique: true,
	}
);

const twoStepProofSchema = new Schema(
	{
		/** Critical actions stay quiet for 30 minutes from here. */
		confirmedAt: { required: true, type: Date },
		expiresAt: { required: true, type: Date },
		/** A check made for one action that always asks; used up by it. */
		once: {
			default: null,
			type: new Schema(
				{
					action: { required: true, type: String },
					expiresAt: { required: true, type: Date },
				},
				{ _id: false }
			),
		},
		sessionId: { required: true, type: String, unique: true },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "two_step_proofs", timestamps: true }
);
twoStepProofSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
twoStepProofSchema.index({ userId: 1 });

export const TWO_STEP_CHALLENGE_PURPOSES = ["register", "confirm"] as const;

const twoStepChallengeSchema = new Schema(
	{
		challenge: { required: true, type: String },
		expiresAt: { required: true, type: Date },
		purpose: {
			enum: TWO_STEP_CHALLENGE_PURPOSES,
			required: true,
			type: String,
		},
		sessionId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "two_step_challenges", timestamps: true }
);
twoStepChallengeSchema.index({ purpose: 1, sessionId: 1 }, { unique: true });
twoStepChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
twoStepChallengeSchema.index({ userId: 1 });

/** The only row of `two_step_policy`. */
export const TWO_STEP_POLICY_ID = "staff";

const twoStepPolicySchema = new Schema(
	{
		_id: { default: TWO_STEP_POLICY_ID, type: String },
		/** From here staff without a second step cannot open admin. */
		enforceAt: { required: true, type: Date },
		/** Who was staff when the notice went out, by SteamID. */
		noticeSteamIds: { default: [], type: [String] },
		startedAt: { required: true, type: Date },
	},
	{ collection: "two_step_policy", timestamps: true }
);

export const TwoStepModel = defineModel("TwoStep", twoStepSchema);
export type TwoStep = InferSchemaType<typeof twoStepSchema>;
export const TwoStepProofModel = defineModel(
	"TwoStepProof",
	twoStepProofSchema
);
export type TwoStepProof = InferSchemaType<typeof twoStepProofSchema>;
export const TwoStepChallengeModel = defineModel(
	"TwoStepChallenge",
	twoStepChallengeSchema
);
export const TwoStepPolicyModel = defineModel(
	"TwoStepPolicy",
	twoStepPolicySchema
);
export type TwoStepPolicy = InferSchemaType<typeof twoStepPolicySchema>;

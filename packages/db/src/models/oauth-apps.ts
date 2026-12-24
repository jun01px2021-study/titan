// Login with Titan (#539): the collections of Better Auth's OAuth provider
// (packages/auth/src/plugins/login-with-titan.ts) that the API server reads
// and manages itself. Field names are the plugin's (1.7.30); it builds the
// indexes of its own fields, so only the expiry index is declared here.
//
// - oauthClient: one row per registered app, owned by `userId`. The secret is
//   stored as a hash only;
// - oauthConsent: what a player shares with an app;
// - oauthAccessToken: tokens given out, by hash, gone when they expire.
//
// `userId` puts all three under the account data policy: an owner's apps, a
// player's consents and their tokens go with the account.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const oauthClientSchema = new Schema(
	{
		_id: { auto: true, type: ObjectId },
		applicationType: { default: "web", type: String },
		/** What the app's own token may read (/api/v1). */
		clientCredentialsScopes: { default: [], type: [String] },
		clientId: { required: true, type: String },
		/** SHA-256 (base64url) of the secret after its prefix. */
		clientSecret: { select: false, type: String },
		createdAt: { default: Date.now, required: true, type: Date },
		/** Off: no new sign-ins, no tokens, no API reads. */
		disabled: { default: false, type: Boolean },
		dpopBoundAccessTokens: { default: false, type: Boolean },
		grantTypes: { default: [], type: [String] },
		name: { required: true, type: String },
		redirectUris: { default: [], type: [String] },
		requirePKCE: { default: true, type: Boolean },
		responseTypes: { default: [], type: [String] },
		scopes: { default: [], type: [String] },
		skipConsent: { default: false, type: Boolean },
		tokenEndpointAuthMethod: { default: "client_secret_basic", type: String },
		updatedAt: { default: Date.now, required: true, type: Date },
		/** The app's own website, shown to players. */
		uri: { type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "oauthClient", versionKey: false }
);

const oauthConsentSchema = new Schema(
	{
		_id: { auto: true, type: ObjectId },
		clientId: { required: true, type: String },
		createdAt: { default: Date.now, type: Date },
		scopes: { default: [], type: [String] },
		updatedAt: { default: Date.now, type: Date },
		userId: { ref: "User", type: ObjectId },
	},
	{ collection: "oauthConsent", versionKey: false }
);

const oauthAccessTokenSchema = new Schema(
	{
		_id: { auto: true, type: ObjectId },
		clientId: { required: true, type: String },
		createdAt: { type: Date },
		expiresAt: { required: true, type: Date },
		revoked: { type: Date },
		scopes: { default: [], type: [String] },
		/** SHA-256 (base64url) of the token after its prefix. */
		token: { required: true, select: false, type: String },
		/** Absent on an app's own token (client credentials). */
		userId: { ref: "User", type: ObjectId },
	},
	{ collection: "oauthAccessToken", versionKey: false }
);
oauthAccessTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const OauthClientModel = defineModel("OauthClient", oauthClientSchema);
export const OauthConsentModel = defineModel(
	"OauthConsent",
	oauthConsentSchema
);
export const OauthAccessTokenModel = defineModel(
	"OauthAccessToken",
	oauthAccessTokenSchema
);
export type OauthClientDoc = InferSchemaType<typeof oauthClientSchema>;

// The credential of the public API (#539): an app's own access token, from
// POST /api/auth/oauth2/token with grant_type=client_credentials. Tokens are
// stored as a hash, so the lookup is by hash. A player's sign-in token is not
// one: it is for /api/auth/oauth2/userinfo only.
import {
	ACCESS_TOKEN_PREFIX,
	API_SCOPE,
} from "@hype/auth/plugins/login-with-titan";
import { OauthAccessTokenModel } from "@hype/db";

import { hashOfSecret } from "./apps";
import { usableApp } from "./grants";

const BEARER = /^Bearer\s+(\S{1,200})$/i;

/** The client id of the app this Authorization header belongs to, or null. */
export async function appOfToken(
	authorization: string | undefined,
	now = new Date()
): Promise<string | null> {
	const value = BEARER.exec(authorization ?? "")?.[1];
	if (!value?.startsWith(ACCESS_TOKEN_PREFIX)) {
		return null;
	}
	const token = await OauthAccessTokenModel.findOne({
		expiresAt: { $gt: now },
		revoked: null,
		scopes: API_SCOPE,
		token: hashOfSecret(value.slice(ACCESS_TOKEN_PREFIX.length)),
		userId: null,
	})
		.select("clientId")
		.lean<{ clientId: string }>();
	return token && (await usableApp(token.clientId)) ? token.clientId : null;
}

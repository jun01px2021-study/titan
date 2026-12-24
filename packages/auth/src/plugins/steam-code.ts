// The one-time code of a native sign-in: PKCE and the hand-off to the app.
import { createHash, timingSafeEqual } from "node:crypto";
import { generateRandomString } from "better-auth/crypto";

import { nativeConfirmPage } from "./steam-confirm-page";
import {
	CODE_PREFIX,
	isNativeCallback,
	storeCancel,
	withParams,
} from "./steam-native";
import type { Ctx, StoredState } from "./steam-state";
import type { SteamUser } from "./steam-user";

export const CALLBACK_PATH = "/steam/callback";
const CODE_TTL_SECONDS = 60;

/** A one-time code: the session is created only when it is redeemed. */
interface StoredCode {
	codeChallenge: string;
	/** Who signed in: the code is void once the account is another SteamID64's. */
	steamId: string;
	userId: string;
}

/** base64url(sha256(verifier)) — RFC 7636 S256. */
export function pkceChallenge(verifier: string): string {
	return createHash("sha256").update(verifier).digest("base64url");
}

/** Constant-time check of a verifier against a stored challenge. */
export function verifyPkce(verifier: string, challenge: string): boolean {
	const a = Buffer.from(pkceChallenge(verifier));
	const b = Buffer.from(challenge);
	return a.length === b.length && timingSafeEqual(a, b);
}

export function parseStoredCode(value: string): StoredCode | null {
	try {
		const parsed = JSON.parse(value) as Partial<StoredCode>;
		return typeof parsed.codeChallenge === "string" &&
			typeof parsed.steamId === "string" &&
			typeof parsed.userId === "string"
			? {
					codeChallenge: parsed.codeChallenge,
					steamId: parsed.steamId,
					userId: parsed.userId,
				}
			: null;
	} catch {
		return null;
	}
}

/**
 * Native code exchange: no cookie and no session at the callback, a one-time
 * code bound to the challenge, the user and their SteamID64 instead (the
 * session is created when it is redeemed). A claimed https callback (App Link /
 * Universal Link) gets it by redirect; a custom scheme only after the user
 * confirms.
 */
export async function handOffCode(
	ctx: Ctx,
	input: {
		codeChallenge: string;
		steamId: string;
		stored: StoredState;
		user: SteamUser;
	}
) {
	const { stored, user } = input;
	const code = generateRandomString(48, "a-z", "A-Z", "0-9");
	const value: StoredCode = {
		codeChallenge: input.codeChallenge,
		steamId: input.steamId,
		userId: user.id,
	};
	await ctx.context.internalAdapter.createVerificationValue({
		expiresAt: new Date(Date.now() + CODE_TTL_SECONDS * 1000),
		identifier: `${CODE_PREFIX}${code}`,
		value: JSON.stringify(value),
	});
	const continueURL = withParams(stored.callbackURL, { code });
	if (!isNativeCallback(stored.callbackURL)) {
		return ctx.redirect(continueURL);
	}
	const cancel = await storeCancel(ctx, code, stored.errorCallbackURL);
	return nativeConfirmPage({
		account: { image: user.image, name: user.name },
		cancelURL: `${ctx.context.baseURL}${CALLBACK_PATH}?cancel=${cancel}`,
		continueURL,
		expiresInSeconds: CODE_TTL_SECONDS,
	});
}

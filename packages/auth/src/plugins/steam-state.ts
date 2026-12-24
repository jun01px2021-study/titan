// The stored `state` of a Steam sign-in, the callback URLs it may use and
// where a failed one goes.
import type { GenericEndpointContext } from "@better-auth/core";
import { APIError } from "better-auth/api";

import { signBanToken } from "../lib/ban-token";
import { isLoopbackCallback } from "./steam-loopback";
import { isNativeCallback, nativeErrorPage } from "./steam-native";

export const STATE_PREFIX = "steam-openid:";

export interface StoredState {
	callbackURL: string;
	/** PKCE S256 challenge: the callback hands out a code, not a cookie. */
	codeChallenge?: string;
	errorCallbackURL: string;
}

export type Ctx = GenericEndpointContext;

export function assertTrusted(ctx: Ctx, url: string, label: string): void {
	// A loopback port is random, so no list holds it; begin() wants S256 for it.
	const trusted =
		isLoopbackCallback(url) ||
		ctx.context.isTrustedOrigin(url, { allowRelativePaths: true });
	if (!trusted) {
		throw APIError.from("FORBIDDEN", {
			code: "INVALID_CALLBACK_URL",
			message: `Invalid ${label}`,
		});
	}
}

/** Redirect to `url` with `?error=code` (relative URLs stay relative); an app gets our page. */
export function errorRedirect(
	ctx: Ctx,
	url: string,
	code: string,
	extra: Record<string, string> = {}
) {
	const target = new URL(url, ctx.context.baseURL);
	target.searchParams.set("error", code);
	for (const [k, v] of Object.entries(extra)) {
		target.searchParams.set(k, v);
	}
	if (isNativeCallback(url)) {
		return nativeErrorPage(ctx, target.toString(), code, extra);
	}
	const isRelative = url.startsWith("/") && !url.startsWith("//");
	return ctx.redirect(
		isRelative
			? `${target.pathname}${target.search}${target.hash}`
			: target.toString()
	);
}

/**
 * Redirect for a sign-in refused after Steam verified the SteamID. A banned
 * player gets a short-lived token so /banned can show their own ban (reason,
 * expiry, ID) and take an appeal without a session.
 */
export function signInFailedRedirect(
	ctx: Ctx,
	url: string,
	steamId: string,
	error: unknown
) {
	const code =
		error instanceof APIError && typeof error.body?.code === "string"
			? error.body.code.toLowerCase()
			: "steam_sign_in_failed";
	const extra =
		code === "banned_user"
			? { ban: signBanToken(ctx.context.secret, steamId) }
			: undefined;
	return errorRedirect(ctx, url, code, extra);
}

/** Consume the stored state (single use) and re-check its URLs. */
export async function consumeState(
	ctx: Ctx,
	state: string
): Promise<StoredState | null> {
	const verification =
		await ctx.context.internalAdapter.consumeVerificationValue(
			`${STATE_PREFIX}${state}`
		);
	if (!verification) {
		return null;
	}
	try {
		const stored = JSON.parse(verification.value) as StoredState;
		assertTrusted(ctx, stored.callbackURL, "callbackURL");
		assertTrusted(ctx, stored.errorCallbackURL, "errorCallbackURL");
		return stored;
	} catch {
		return null;
	}
}

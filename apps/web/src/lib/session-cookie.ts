/**
 * Names of the Better Auth session cookie: `advanced.cookiePrefix` of
 * `createAuth` (packages/auth/src/index.ts) plus `.session_token`, with the
 * `__Secure-` prefix when the site runs on https. `session.test.ts` derives
 * both from the auth package's source and from Better Auth itself, so a
 * rename fails that test instead of signing everybody out here.
 */
export const SESSION_COOKIE_NAMES = [
	"hype.session_token",
	"__Secure-hype.session_token",
] as const;

/** True when the request carries a session cookie under either name. */
export const hasSessionCookie = (store: {
	has: (name: string) => boolean;
}): boolean => SESSION_COOKIE_NAMES.some((name) => store.has(name));

// Which requests load a web session at all, and what a scoped (in-game MOTD)
// session may call. Moved unchanged out of lib/http.ts, which re-exports it.
import { findPublicRead, PUBLIC_READS } from "@hype/contracts/public-reads";

const GAME_V1 = "/api/game/v1/";
const GAME_V1_STAFF = `${GAME_V1}admin/`;
const GAME_V1_PUBLIC = `${GAME_V1}public/`;

/**
 * Game API v1 server-to-server routes: everything under `/api/game/v1/`
 * except the staff pages (`/admin/*`, cookie + role) and the MOTD browser
 * landing (`/public/*`). They authenticate with the game server's Bearer
 * token only (`routes/game/auth.ts`), never with cookies, so they skip the
 * web session, user CSRF, `idempotent()` and the generic ETag middleware
 * (snapshot ETags are part of the game contract).
 */
export const isGameServerRoute = (path: string): boolean =>
	path.startsWith(GAME_V1) &&
	!path.startsWith(GAME_V1_STAFF) &&
	!path.startsWith(GAME_V1_PUBLIC);

/**
 * Viewer-independent reads that signed-in tabs poll but that are not in the
 * web's `PUBLIC_READS` registry (their responses are `no-store`): the server
 * browser payload (every 5 s) and the home activity feed (every 15 s).
 */
const SESSION_FREE_EXTRA: readonly string[] = [
	"/api/servers",
	"/api/core/activities",
];

/**
 * Route patterns whose GET answers the same for every caller, so the session
 * middleware does not load a session for them: `PUBLIC_READS`
 * (`@hype/contracts/public-reads`) plus `SESSION_FREE_EXTRA`. A handler on
 * this list sees `user`, `session` and `profile` as null even when the
 * request carries a valid cookie, so it must never read them (also not
 * through `requireUser`, `requireRole` or a per-user `rateLimit`):
 * `lib/session-free-reads.test.ts` walks the list and fails when one does.
 */
export const SESSION_FREE_READS: readonly string[] = [
	...PUBLIC_READS.map((entry) => entry.path),
	...SESSION_FREE_EXTRA,
];

/** True for a GET (or HEAD, which Hono routes as GET) of a `SESSION_FREE_READS` path. */
export const isSessionFreeRead = (method: string, path: string): boolean =>
	(method === "GET" || method === "HEAD") &&
	(SESSION_FREE_EXTRA.includes(path) || findPublicRead(path) !== undefined);

/**
 * Only the game API's staff pages use the web session. Loading one for the
 * server routes is wasted work, and the MOTD landing reads (and replaces) the
 * scoped cookie itself: a scoped MOTD cookie must not block the next MOTD
 * exchange (403 SCOPE). Viewer-independent public reads skip it too: two to
 * three MongoDB round trips per poll for an answer that ignores the viewer.
 */
export const skipsWebSession = (method: string, path: string): boolean =>
	path.startsWith("/api/auth/") ||
	isGameServerRoute(path) ||
	path.startsWith(GAME_V1_PUBLIC) ||
	isSessionFreeRead(method, path);

/**
 * Routes a scoped (`game-motd`) session may use: read-only views plus marking
 * notifications read. Everything else answers 403 `SCOPE`.
 */
const SCOPE_ALLOW: readonly { method: string; prefix: string }[] = [
	{ method: "GET", prefix: "/api/core/me" },
	// The web shell's "who is signed in" (same DTO as /me). Also matches
	// /api/core/viewer/..., so keep that path free of other routes.
	{ method: "GET", prefix: "/api/core/viewer" },
	{ method: "GET", prefix: "/api/core/notifications" },
	{ method: "POST", prefix: "/api/core/notifications/read" },
	// The 16+ confirmation, so a player first seen in game can answer it there.
	// "Under 16" is refused here (routes/core/age.ts): it needs a full sign-in.
	{ method: "POST", prefix: "/api/core/age" },
	{ method: "GET", prefix: "/api/social/profiles" },
	{ method: "GET", prefix: "/api/stats" },
	{ method: "GET", prefix: "/api/inventory" },
	{ method: "GET", prefix: "/api/progression" },
	{ method: "GET", prefix: "/api/challenges" },
	{ method: "GET", prefix: "/api/support/help" },
	// The live stream gives a scoped session public hints only (routes/live.ts).
	{ method: "GET", prefix: "/api/live" },
];

/**
 * True when a scoped session may call `method path`. The session-free public
 * reads never load the session, so they answer a scoped cookie exactly like
 * a signed-out request.
 */
export function scopeAllows(method: string, path: string): boolean {
	const m = method === "HEAD" ? "GET" : method;
	return (
		isSessionFreeRead(m, path) ||
		SCOPE_ALLOW.some(
			(a) =>
				a.method === m && (path === a.prefix || path.startsWith(`${a.prefix}/`))
		)
	);
}

/** Better Auth endpoints a scoped session may call (no linking, no account changes). */
export const scopeAllowsAuth = (path: string): boolean =>
	path === "/api/auth/sign-out" || path === "/api/auth/get-session";

// The ban lockout in the launcher (#835): while the titan.tf account is
// banned, the ban screen (components/ban-screen.tsx) replaces the whole
// launcher and titan.tf refuses its requests with 403 BANNED. Pure but for
// the listener list; the hook that follows the account is ban-watch.ts.
import { BANNED_CODE } from "@hype/contracts/core";

import type { SiteAnswer } from "../site/answer";
import type { Account } from "./types";

/** The ban as `get_account` carries it. */
export type AccountBan = NonNullable<Account["ban"]>;

/** The ban that locks this account out, or null (signed out included). */
export const banOf = (me: Account | null | undefined): AccountBan | null =>
	me?.ban ?? null;

/** A command that titan.tf refused because of a ban. */
export const isBannedError = (error: unknown): boolean =>
	typeof error === "object" &&
	error !== null &&
	"code" in error &&
	error.code === BANNED_CODE;

/** Carries the account's own ban while it is locked out. */
const VIEWER_PATH = "/api/core/viewer";

/** An answer to the website's components that says the account is banned. */
export function isBannedAnswer(
	path: string,
	{ body, status }: Pick<SiteAnswer, "body" | "status">
): boolean {
	const viewer = status === 200 && path.split("?")[0] === VIEWER_PATH;
	if (status !== 403 && !viewer) {
		return false;
	}
	try {
		const json = JSON.parse(body) as { ban?: unknown; error?: unknown } | null;
		return viewer ? Boolean(json?.ban) : isBannedError(json?.error);
	} catch {
		return false;
	}
}

/** "Permanent", or "Expires <date>" with the date as `format` writes it. */
export function banExpiry(
	ban: Pick<AccountBan, "expiresAt" | "permanent">,
	format: (iso: string) => string
): string {
	if (ban.permanent || !ban.expiresAt) {
		return "Permanent";
	}
	return `Expires ${format(ban.expiresAt)}`;
}

/** Many requests fail at once when a ban lands: one notice per window. */
export const BANNED_NOTICE_GAP_MS = 5000;

const listeners = new Set<() => void>();
let lastNotice = Number.NEGATIVE_INFINITY;

/** Called when titan.tf said the account is banned; returns an unsubscribe. */
export function onBanned(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

/** titan.tf said the account is banned: the listeners read it again. */
export function noteBanned(now: number = Date.now()) {
	if (now - lastNotice < BANNED_NOTICE_GAP_MS) {
		return;
	}
	lastNotice = now;
	for (const notify of listeners) {
		notify();
	}
}

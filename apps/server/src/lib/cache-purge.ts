// Clears Cloudflare's copies of a file that was just deleted from the media
// bucket. Without this a removed picture stays open at its address until the
// copy runs out (about 2 hours, longer when the file says so).
//
// Cloudflare keeps one copy per Origin header, so the plain address and the
// one of each of our own sites are cleared. Copies in a visitor's own browser
// are out of reach.
//   POST /zones/{zone}/purge_cache  { files: [url | { url, headers }] }
// (https://developers.cloudflare.com/cache/how-to/purge-cache/). The token
// needs "Cache Purge" on the zone of the media address and nothing else.
import { getTrustedOrigins, type OriginEnv } from "@hype/auth/lib/origins";

import { logEvent } from "./request-log";
import type { UploadStorage } from "./upload-storage";

const API = "https://api.cloudflare.com/client/v4";
const ZONE_ID = /^[a-f0-9]{32}$/;
const TIMEOUT_MS = 5000;
const ATTEMPTS = 2;

export interface CachePurgeEnv extends Partial<OriginEnv> {
	CLOUDFLARE_CACHE_PURGE_TOKEN?: string;
	CLOUDFLARE_ZONE_ID?: string;
}

export type PurgeFetch = (url: string, init: RequestInit) => Promise<Response>;

/** Clears every copy of one public address. Never throws. */
export type CachePurge = (url: string) => Promise<void>;

/** Our own sites, whose requests carry an Origin header. */
function ownOrigins({
	BETTER_AUTH_URL,
	CORS_ORIGIN,
	TRUSTED_ORIGINS,
}: CachePurgeEnv): string[] {
	if (!(BETTER_AUTH_URL && CORS_ORIGIN)) {
		return [];
	}
	return getTrustedOrigins(
		{ BETTER_AUTH_URL, CORS_ORIGIN, TRUSTED_ORIGINS },
		{ includeNative: false }
	);
}

/** The purge the config describes, or null without a token or a zone. */
export function cachePurgeFromEnv(
	env: CachePurgeEnv,
	send: PurgeFetch = (url, init) => fetch(url, init)
): CachePurge | null {
	const token = env.CLOUDFLARE_CACHE_PURGE_TOKEN?.trim();
	const zone = env.CLOUDFLARE_ZONE_ID?.trim() ?? "";
	if (!(token && ZONE_ID.test(zone))) {
		return null;
	}
	const origins = ownOrigins(env);

	const attempt = async (url: string) => {
		const res = await send(`${API}/zones/${zone}/purge_cache`, {
			body: JSON.stringify({
				files: [
					url,
					...origins.map((origin) => ({ headers: { Origin: origin }, url })),
				],
			}),
			headers: {
				authorization: `Bearer ${token}`,
				"content-type": "application/json",
			},
			method: "POST",
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		const answer = (await res.json().catch(() => null)) as {
			success?: boolean;
		} | null;
		if (!(res.ok && answer?.success)) {
			throw new Error(`Cloudflare cache purge: HTTP ${res.status}`);
		}
	};

	return async (url) => {
		for (let left = ATTEMPTS - 1; left >= 0; left -= 1) {
			try {
				// biome-ignore lint/performance/noAwaitInLoops: a second try after the first failed
				await attempt(url);
				return;
			} catch (error) {
				if (left === 0) {
					// The file itself is gone; the copy runs out by itself.
					logEvent("warn", { action: "media.cache_purge_failed", url }, error);
				}
			}
		}
	};
}

/** `storage`, clearing the public copies of every object it deletes. */
export function purgeOnDelete(
	storage: UploadStorage,
	publicUrl: (key: string) => string,
	purge: CachePurge
): UploadStorage {
	return {
		...storage,
		async delete(key) {
			// First the file, or Cloudflare could fetch and keep it again.
			await storage.delete(key);
			await purge(publicUrl(key));
		},
	};
}

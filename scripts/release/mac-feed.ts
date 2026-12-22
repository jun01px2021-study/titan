/**
 * latest.json of a release without a Mac build (GitHub had no Mac machine for
 * it, scripts/release/mac-gate.ts).
 *
 * Its Mac disk image stays the last good one, taken from the live feed, so
 * titan.tf/downloads keeps offering it. The updater's own Mac keys
 * (`darwin-aarch64`, `darwin-aarch64-app`) are left out: latest.json has one
 * version for every system, so an installed Mac would take the old file for
 * the new version and install it again and again. Mac builds read
 * latest-mac.json, which only a release with a Mac build writes.
 */
import { downloadsOrigin, RELEASES_PATH } from "./launcher-feed";

/** The feed key of the Mac disk image; no updater reads it. */
export const MAC_DOWNLOAD = "darwin-aarch64-dmg";

const DMG_FILE = /^\d+\.\d+\.\d+\/[A-Za-z0-9._+-]+\.dmg$/u;
const SHA256 = /^[0-9a-f]{64}$/u;

export interface KeptEntry {
	sha256: string;
	signature: string;
	size: number;
	url: string;
}

/** The disk image entry of the live latest.json; anything unexpected fails. */
export function keptMacDownload(live: unknown, baseUrl: string): KeptEntry {
	const folder = `${downloadsOrigin(baseUrl)}${RELEASES_PATH}`;
	const { platforms } = (live ?? {}) as {
		platforms?: Record<string, Partial<KeptEntry>>;
	};
	const { sha256, signature, size, url } = platforms?.[MAC_DOWNLOAD] ?? {};
	if (
		!(
			sha256 &&
			SHA256.test(sha256) &&
			signature &&
			size &&
			Number.isInteger(size) &&
			url?.startsWith(folder) &&
			DMG_FILE.test(url.slice(folder.length))
		)
	) {
		throw new Error(`the live feed has no usable ${MAC_DOWNLOAD}`);
	}
	return { signature, url, sha256, size };
}

/** Adds the live feed's disk image to a release that has no Mac file. */
export function keepMacDownload(
	platforms: Record<string, KeptEntry>,
	live: unknown,
	baseUrl: string | undefined
): void {
	if (baseUrl === undefined) {
		throw new Error("--keep-mac needs --base-url");
	}
	if (Object.keys(platforms).some((key) => key.startsWith("darwin-"))) {
		throw new Error("--keep-mac is for a release without a Mac build");
	}
	platforms[MAC_DOWNLOAD] = keptMacDownload(live, baseUrl);
}

/**
 * What the live launcher feeds say about the Mac: the newest launcher, and
 * the newest one with a Mac build. They differ from the moment a release is out
 * for Windows until its Mac files are added (.github/workflows/desktop.yml),
 * which can take long when GitHub has no Mac machine
 * (scripts/release/mac-later.ts).
 */
import { semver } from "bun";

export interface LiveVersions {
	/** latest.json: the newest launcher. */
	latest: string;
	/** latest-mac.json: the newest one with a Mac build. */
	mac: string;
}

/** True: `version` is the live launcher, and Macs don't have it yet. */
export const missesMac = (version: string, live: LiveVersions) =>
	version === live.latest && semver.order(live.mac, version) < 0;

async function versionOf(feed: string): Promise<string> {
	const url = `${process.env.DOWNLOADS_ORIGIN}/launcher/${feed}`;
	const response = await fetch(url, {
		headers: { "cache-control": "no-cache" },
	});
	if (!response.ok) {
		throw new Error(`${url} answered ${response.status}`);
	}
	const { version } = (await response.json()) as { version?: unknown };
	if (typeof version !== "string") {
		throw new Error(`${url} has no version`);
	}
	return version;
}

export async function liveVersions(): Promise<LiveVersions> {
	const [latest, mac] = await Promise.all([
		versionOf("latest.json"),
		versionOf("latest-mac.json"),
	]);
	return { latest, mac };
}

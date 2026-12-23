#!/usr/bin/env bun
/**
 * The files that add a later Mac build to a launcher release that is already
 * out for Windows (scripts/release/release-files.sh, LATE=true).
 *
 *   bun scripts/release/mac-add.ts --dir <release dir> --live <live latest.json> --sums <the release's SHA256SUMS>
 *
 * <release dir> holds the Mac files alone, with the latest.json and the
 * SHA256SUMS that desktop-assets.ts wrote for them. Both are written again for
 * the whole release: the live latest.json with only its Mac entries replaced,
 * and the release's sums with the Mac files added.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg } from "./args";
import { type LatestJson, sha256Hex } from "./desktop-assets";
import { sha256sumLine } from "./launcher-feed";

const FEED = "latest.json";
const SUM_LINE = /^(?<hash>[0-9a-f]{64}) {2}(?<name>[A-Za-z0-9._+-]+)$/u;

const isMac = (key: string) => key.startsWith("darwin-");

/** The live latest.json with the Mac entries of `mac`, and nothing else changed. */
export function withMac(live: LatestJson, mac: LatestJson): LatestJson {
	if (live.version !== mac.version) {
		throw new Error(
			`the live launcher is ${live.version}, this Mac build is ${mac.version}`
		);
	}
	const added = Object.entries(mac.platforms);
	if (added.length === 0 || !added.every(([key]) => isMac(key))) {
		throw new Error("a later Mac build has Mac files and no others");
	}
	const kept = Object.entries(live.platforms).filter(([key]) => !isMac(key));
	if (!kept.some(([key]) => key === "windows-x86_64")) {
		throw new Error("the live feed has no Windows launcher");
	}
	return { ...live, platforms: Object.fromEntries([...kept, ...added]) };
}

function parseSums(text: string): Map<string, string> {
	const sums = new Map<string, string>();
	for (const line of text.split("\n").filter(Boolean)) {
		const { hash, name } = SUM_LINE.exec(line)?.groups ?? {};
		if (!(hash && name)) {
			throw new Error(`not a SHA256SUMS line: ${line}`);
		}
		sums.set(name, hash);
	}
	return sums;
}

/** The release's sums with the Mac files added and the new latest.json's. */
export function addedSums(released: string, mac: string, feed: string): string {
	const sums = parseSums(released);
	for (const [name, hash] of parseSums(mac)) {
		if (name !== FEED && sums.has(name)) {
			throw new Error(`the release already has ${name}`);
		}
		sums.set(name, hash);
	}
	sums.set(FEED, sha256Hex(new TextEncoder().encode(feed)));
	return [...sums]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([name, hash]) => sha256sumLine(hash, name))
		.join("");
}

if (import.meta.main) {
	const args = process.argv.slice(2);
	const read = (path: string) => readFileSync(path, "utf8");
	const feedPath = join(arg(args, "dir"), FEED);
	const sumsPath = join(arg(args, "dir"), "SHA256SUMS");
	const live = JSON.parse(read(arg(args, "live"))) as LatestJson;
	const latest = withMac(live, JSON.parse(read(feedPath)) as LatestJson);
	const feed = `${JSON.stringify(latest, null, 2)}\n`;
	writeFileSync(
		sumsPath,
		addedSums(read(arg(args, "sums")), read(sumsPath), feed)
	);
	writeFileSync(feedPath, feed);
}

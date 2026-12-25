// The content packs a player's launcher last reported (LauncherPacks, #1442).
import { LauncherPacksModel, mongoose } from "@hype/db";

import { packsUsedOn } from "../content/pack-use";
import { listPacks } from "../content/store";

/**
 * An older report says nothing. Only the launcher changes the packs, so a
 * report stays true while the launcher is closed; that is why it is this long.
 */
const REPORT_MAX_AGE_MS = 30 * 86_400_000;
/** `defaultVersion` ends with this much of the tree hash. */
const VERSION_HASH_LENGTH = 8;

/** A pack that is turned on in the player's TF2, and the version they have. */
export interface ReportedPack {
	key: string;
	version: string;
}

export interface LauncherPacksReport {
	packs: ReportedPack[];
	reportedAt: string;
}

/** Replaces the player's report. `userId` comes from the session only. */
export async function saveLauncherPacks(
	userId: string,
	packs: readonly ReportedPack[],
	now = new Date()
): Promise<LauncherPacksReport> {
	const stored = packs.map(({ key, version }) => ({ key, version }));
	await LauncherPacksModel.updateOne(
		{ userId: new mongoose.Types.ObjectId(userId) },
		{ $set: { packs: stored, reportedAt: now } },
		{ upsert: true }
	);
	return { packs: stored, reportedAt: now.toISOString() };
}

/** Key and version of each pack that is on in the last report; null for no report or an old one. */
async function reportedVersions(
	userId: mongoose.Types.ObjectId,
	now: Date
): Promise<Map<string, string> | null> {
	const report = await LauncherPacksModel.findOne({
		reportedAt: { $gt: new Date(now.getTime() - REPORT_MAX_AGE_MS) },
		userId,
	}).lean();
	if (!report) {
		return null;
	}
	const versions = new Map<string, string>();
	for (const { key, version } of report.packs) {
		versions.set(key, version);
	}
	return versions;
}

/**
 * The launcher goes by the files: the same ones under a new version number are
 * no update.
 */
function isCurrent(
	pack: { treeHash: string; version: string },
	version: string
): boolean {
	return (
		version === pack.version ||
		version.endsWith(`-${pack.treeHash.slice(0, VERSION_HASH_LENGTH)}`)
	);
}

/**
 * Keys of the packs that are on in the player's TF2 and current, in the order of
 * the pack list (#2074): their files are in the game. [] when nothing says so.
 */
export async function currentPacksOf(
	userId: mongoose.Types.ObjectId,
	now = new Date()
): Promise<string[]> {
	const versions = await reportedVersions(userId, now);
	if (!versions || versions.size === 0) {
		return [];
	}
	const offered = await listPacks();
	return offered
		.filter((pack) => {
			const version = versions.get(pack.key);
			return version !== undefined && isCurrent(pack, version);
		})
		.map((pack) => pack.key);
}

/**
 * Names of the player's packs that titan.tf has a newer version of, in the
 * order of the pack list; [] when all are current. Null when there is nothing
 * to compare: no report, an old one, or no pack turned on. A pack titan.tf no
 * longer offers can't be updated, so it is left out. With `map`, so is a pack
 * that a server on that map does not use (content/pack-use.ts).
 */
export async function outdatedPacksOf(
	userId: mongoose.Types.ObjectId,
	map = "",
	now = new Date()
): Promise<string[] | null> {
	const versions = await reportedVersions(userId, now);
	if (!versions || versions.size === 0) {
		return null;
	}
	const offered = await listPacks();
	const outdated = offered.filter((pack) => {
		const version = versions.get(pack.key);
		return version !== undefined && !isCurrent(pack, version);
	});
	if (map === "" || outdated.length === 0) {
		return outdated.map((pack) => pack.name);
	}
	const used = await packsUsedOn(
		map,
		outdated.map((pack) => pack.key)
	);
	return outdated.filter((pack) => used.has(pack.key)).map((pack) => pack.name);
}

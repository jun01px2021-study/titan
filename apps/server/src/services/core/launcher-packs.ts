// The content packs a player's launcher last reported (LauncherPacks, #1442).
import { LauncherPacksModel, mongoose } from "@hype/db";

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

// Does a player use the Titan launcher (#45)? See hasLauncher.
//
// With a live sign-in the answer also names the player's outdated content packs
// (#1442). A signed-out launcher can't report an update, so its last report may
// be wrong and is not used. The server sends its map, and only packs that map
// uses are named; without a map (an older plugin) every outdated pack is.
// `currentPacks` are the ones whose files the player's game has (#2074).
import { UserModel } from "@hype/db";
import type { PlayerLauncherResponse } from "@hype/game-contract";

import { currentPacksOf, outdatedPacksOf } from "../../core/launcher-packs";
import { hasLauncher } from "../../core/launcher-sign-in";

const NO_LAUNCHER: PlayerLauncherResponse = {
	currentPacks: [],
	launcher: false,
	outdatedPacks: null,
};

export async function playerLauncher(
	steamId: string,
	map = "",
	now = new Date()
): Promise<PlayerLauncherResponse> {
	const user = await UserModel.findOne({ steamId }, { _id: 1 }).lean();
	if (!(user?._id && (await hasLauncher(user._id, now)))) {
		return NO_LAUNCHER;
	}
	const [currentPacks, outdatedPacks] = await Promise.all([
		currentPacksOf(user._id, now),
		outdatedPacksOf(user._id, map, now),
	]);
	return { currentPacks, launcher: true, outdatedPacks };
}

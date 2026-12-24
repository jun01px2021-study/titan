// Private player reads of the game API follow the snapshot rule (§7.1): the
// calling server may read private data, and the player has an open session on
// it (or one that ended < 10 min ago). Shared by the domain routers.
import type { Context } from "hono";

import { HttpError, notFound } from "../../lib/http";
import {
	presentOnServer,
	privateReadsAllowed,
} from "../../services/game/core/presence";
import type { ObjectId } from "../../services/game/core/types";
import { activePreset } from "../../services/game/items/common";
import { playerOf } from "../../services/game/items/reads";
import { type GameEnv, gameServer } from "./auth";

/** Throws 403 FORBIDDEN_CAPABILITY or 403 NOT_PRESENT. */
export async function assertPrivateRead(
	c: Context<GameEnv>,
	steamId: string
): Promise<void> {
	const server = gameServer(c);
	if (!privateReadsAllowed(server)) {
		throw new HttpError(
			403,
			"FORBIDDEN_CAPABILITY",
			"This server may not read private player data."
		);
	}
	const present = await presentOnServer(server._id, [steamId], new Date());
	if (!present.has(steamId)) {
		throw new HttpError(
			403,
			"NOT_PRESENT",
			"The player has no session on this server."
		);
	}
}

/** The player, when present on the calling server (private visibility). */
export async function privatePlayer(c: Context<GameEnv>, steamId: string) {
	const player = await playerOf(steamId);
	if (!player?.userId) {
		throw notFound();
	}
	await assertPrivateRead(c, steamId);
	return {
		preset: activePreset(player, gameServer(c)),
		userId: player.userId as unknown as ObjectId,
	};
}

// Tells a player once about `!invite`, after a mission they won (#2090). The
// chat tips have the same command; nothing else mentions it by itself.
import { GamePlayerSocialModel, REFERRAL_REWARD_GEMS } from "@hype/db";
import {
	PLAYERS_INVITE_NOTICE,
	type PlayersInviteNotice,
} from "@hype/game-contract";

import type { EventCtx } from "../core/registry";

const TEXT = `Good game! Want to play this with a friend? Type \`/invite\`. When a new friend joins and plays, you both get ${REFERRAL_REWARD_GEMS.toLocaleString("en-US")} gems.`;

export async function tellInvite(
	ctx: EventCtx,
	steamIds: readonly string[]
): Promise<void> {
	if (steamIds.length === 0) {
		return;
	}
	const { session } = ctx;
	const told = await GamePlayerSocialModel.find(
		{ inviteToldAt: { $ne: null }, steamId: { $in: [...steamIds] } },
		{ steamId: 1 },
		{ session }
	).lean<{ steamId: string }[]>();
	const done = new Set(told.map(({ steamId }) => steamId));
	const fresh = steamIds.filter((steamId) => !done.has(steamId));
	if (fresh.length === 0) {
		return;
	}
	await GamePlayerSocialModel.bulkWrite(
		fresh.map((steamId) => ({
			updateOne: {
				filter: { steamId },
				update: { $set: { inviteToldAt: ctx.occurredAt } },
				upsert: true,
			},
		})),
		{ session }
	);
	const notice: PlayersInviteNotice = { text: TEXT };
	for (const steamId of fresh) {
		ctx.notice(steamId, PLAYERS_INVITE_NOTICE, notice);
	}
}

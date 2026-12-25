// The one time the game tells a player about `!invite` (#2090): after a mission
// they won. titan-chat prints it like a chat tip, for players with tips on.
import { z } from "zod";

/** Notice in the batch answer of `mvm.mission.complete`. Payload `PlayersInviteNotice`. */
export const PLAYERS_INVITE_NOTICE = "players.invite";

export const PlayersInviteNotice = z.object({
	/** The chat line; the plugin colours a part between two backticks. */
	text: z.string().max(200),
});
export type PlayersInviteNotice = z.infer<typeof PlayersInviteNotice>;

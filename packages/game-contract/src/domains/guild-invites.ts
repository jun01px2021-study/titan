// Domain contract: in-game guild invites (#718), part of the players-chat
// domain (ARCHITECTURE.md §15.2).
//
// The website's guild invites, answered in game. Everything goes through the
// same service code and limits as the website (apps/server services/guilds);
// the game server's token acts for a player who is on it (private read rule:
// the server may read private data and the player has a session on it).
// - `social.guildInvites` (snapshot) counts the player's open invites, so an
//   invite sent on the website, answered, withdrawn or lapsed reaches the game
//   within about a second;
// - `GET /players/:steamId64/guild-invites` lists them (guild, who sent it);
// - `POST /players/:steamId64/guild-invites/answer` accepts or declines one.
// Business outcomes answer 200 with a `status` and a `message` the plugin
// prints; only auth, presence and validation fail with an error status.
import { z } from "zod";

/** A guild tag as typed: 2 to 5 letters or digits, any case. */
export const GameGuildTag = z
	.string()
	.trim()
	.regex(/^[A-Za-z0-9]{2,5}$/, "2 to 5 letters or digits");

/** One open guild invite of a player. */
export const GameGuildInvite = z.object({
	/** Display name of the player who sent it ("" when unknown). */
	by: z.string(),
	/** Unix seconds when it lapses. */
	expiresAt: z.number().int(),
	name: z.string(),
	tag: z.string(),
});
export type GameGuildInvite = z.infer<typeof GameGuildInvite>;

/** `GET /players/:steamId64/guild-invites`: newest first. */
export const GameGuildInvitesResponse = z.object({
	items: z.array(GameGuildInvite),
});
export type GameGuildInvitesResponse = z.infer<typeof GameGuildInvitesResponse>;

export const GameGuildInviteAnswerBody = z.object({
	accept: z.boolean(),
	tag: GameGuildTag,
});
export type GameGuildInviteAnswerBody = z.infer<
	typeof GameGuildInviteAnswerBody
>;

/**
 * What happened:
 * - `joined`: accepted, the player is in the guild now;
 * - `requested`: the invite was withdrawn while they accepted, so the guild
 *   got a join request instead (what the website does then);
 * - `declined`: the invite is closed (the guild waits out its cooldown);
 * - `gone`: no open invite from that guild any more, `message` says what
 *   became of it (answered, withdrawn, lapsed, the guild is gone);
 * - `refused`: the guild rules said no, `message` says why (a full guild,
 *   already in a guild);
 * - `not_linked`: the player has no titan.tf account yet;
 * - `banned`: a banned player cannot use guilds.
 */
export const GAME_GUILD_INVITE_STATUSES = [
	"joined",
	"requested",
	"declined",
	"gone",
	"refused",
	"not_linked",
	"banned",
] as const;

export const GameGuildInviteResult = z.object({
	/** One plain sentence for the chat line (no colour codes). */
	message: z.string(),
	status: z.enum(GAME_GUILD_INVITE_STATUSES),
	/** The guild it concerns. */
	tag: z.string(),
});
export type GameGuildInviteResult = z.infer<typeof GameGuildInviteResult>;

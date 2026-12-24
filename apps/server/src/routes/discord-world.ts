// The Discord bot's world routes, under /api/discord/bot (routes/discord.ts,
// which checks the bot's token first). Public data only, no asker, apart from
// the two answers to a guild invite.
//
//   GET /bot/guild    a guild by tag: summary, top members, last week's score
//   POST /bot/guild/accept   the asker takes the guild's invite
//   POST /bot/guild/invites/:id/answer   the asker accepts or declines one (DM buttons)
//   GET /bot/item     an item by name or id, with its market numbers
//   GET /bot/events   the events on now and the next ones
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, objectId, validate } from "../lib/http";
import { describe } from "../lib/route-meta";
import { eventsView } from "../services/discord-bot/events";
import { guildView } from "../services/discord-bot/guild";
import {
	acceptGuildInvite,
	answerInviteDm,
} from "../services/discord-bot/guild-invite";
import { itemView } from "../services/discord-bot/item";
import {
	DISCORD_USER_HEADER,
	discordUserHeaderSchema,
} from "../services/discord-bot/schemas";
import {
	eventsViewSchema,
	guildInviteAnswerSchema,
	guildViewSchema,
	inviteDmAnswerSchema,
	itemLookupSchema,
} from "../services/discord-bot/world-schemas";

const tagQuery = z.object({ tag: z.string().trim().min(1).max(16) });
const itemQuery = z.object({ q: z.string().trim().min(1).max(64) });

export const discordWorldRoutes = (authNote: string, idNote: string) =>
	new Hono<AppEnv>()
		.get(
			"/guild",
			describe({
				description: `${authNote} A guild by tag, in any case (GET /api/guilds/{tag}): its summary, owner, top 5 members by XP and last week's guild contracts score.`,
				response: guildViewSchema,
				summary: "A guild for the Discord bot",
				tags: ["discord"],
			}),
			validate("query", tagQuery),
			async (c) => c.json(await guildView(c.req.valid("query").tag))
		)
		.post(
			"/guild/accept",
			describe({
				description: `${authNote} ${idNote} The player linked to the Discord account in the header accepts the open invite of the guild with this tag, as POST /api/guilds/{tag}/join does on the website. status "no_invite": that guild has no open invite for them, and nothing changes. "refused" carries the website's reason (the guild is full, or the player is in one).`,
				response: guildInviteAnswerSchema,
				summary: "Accept a guild invite from Discord",
				tags: ["discord"],
			}),
			validate("header", discordUserHeaderSchema),
			validate("json", tagQuery),
			async (c) => {
				const answer = await acceptGuildInvite(
					c.req.valid("header")[DISCORD_USER_HEADER],
					c.req.valid("json").tag
				);
				// What happened, never to whom.
				c.get("log")?.set({ discord: { guildInvite: answer.status } });
				return c.json(answer);
			}
		)
		.post(
			"/guild/invites/:id/answer",
			describe({
				description: `${authNote} ${idNote} The Accept and Decline buttons of a guild invite sent as a direct message: the player linked to the Discord account in the header answers this invite, by the website's rules. status "gone": the invite is not theirs, or was answered, withdrawn or has lapsed. "refused" keeps it open, with the reason in message (the guild is full, or the player is in one). "requested": it was withdrawn at that moment, so the player asked to join instead.`,
				response: inviteDmAnswerSchema,
				summary: "Accept or decline a guild invite from its Discord message",
				tags: ["discord"],
			}),
			validate("header", discordUserHeaderSchema),
			validate("param", z.object({ id: objectId })),
			validate("json", z.object({ accept: z.boolean() })),
			async (c) => {
				const answer = await answerInviteDm(
					c.req.valid("header")[DISCORD_USER_HEADER],
					c.req.valid("param").id,
					c.req.valid("json").accept
				);
				// What happened, never to whom.
				c.get("log")?.set({ discord: { guildInvite: answer.status } });
				return c.json(answer);
			}
		)
		.get(
			"/item",
			describe({
				description: `${authNote} A catalogue item by exact or partial name, ObjectId or legacy id, with its shop price and market numbers (GET /api/market/items/{ref}/summary) and the count of listings for credits. Prices are in cents. also: other names that matched.`,
				response: itemLookupSchema,
				summary: "An item and its market for the Discord bot",
				tags: ["discord"],
			}),
			validate("query", itemQuery),
			async (c) => c.json(await itemView(c.req.valid("query").q))
		)
		.get(
			"/events",
			describe({
				description: `${authNote} Approved events (GET /api/events/range): the ones on now, then the next ones of the coming 14 days, at most 8.`,
				response: eventsViewSchema,
				summary: "Events for the Discord bot",
				tags: ["discord"],
			}),
			async (c) => c.json(await eventsView())
		);

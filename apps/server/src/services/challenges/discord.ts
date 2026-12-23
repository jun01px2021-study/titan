// Discord announcements for community challenges, in the "challenges" feed: the
// titan.tf bot, else DISCORD_CHALLENGES_WEBHOOK_URL (discord-feeds/webhooks.ts).
// Neither set: no post.
import { randomUUID } from "node:crypto";

import { absoluteSiteUrl } from "../../lib/site";
import { postInBackground } from "../discord-feeds/post";

const EMBED_COLOR = 0xcf_73_36; // legacy #cf7336
const SITE_URL = absoluteSiteUrl("/contracts/community");

export interface DiscordEmbed {
	description: string;
	thumbnail?: string;
	title: string;
}

/** Best effort: never throws (announcements must not fail a job). */
export function announce(embed: DiscordEmbed): void {
	// Every call is one new thing that happened.
	postInBackground("challenges", randomUUID(), {
		allowed_mentions: { parse: [] },
		embeds: [
			{
				color: EMBED_COLOR,
				description: embed.description,
				title: embed.title,
				url: SITE_URL,
				...(embed.thumbnail ? { thumbnail: { url: embed.thumbnail } } : {}),
			},
		],
	});
}

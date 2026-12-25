/**
 * The guild pages' share cards (#435), read without a session. A tag or code
 * the page would not take, a disbanded guild and an ended invite give null,
 * which shares as the site. What each card shows is in guild-model.ts.
 */
import {
	type GuildActivity,
	type GuildLinkPreview,
	guildLinkCodeSchema,
} from "@hype/contracts/guild-social";
import type { GuildDetail } from "@hype/contracts/guilds";

import type { DetailCardModel } from "./detail-card";
import {
	guildCard,
	guildInviteCard,
	guildLogCard,
	guildResultsCard,
} from "./guild-model";
import { cardRead } from "./read";

type Card = Promise<DetailCardModel | null>;

/** Same shape the pages accept (2 to 5 letters or digits, any case). */
const TAG_RE = /^[A-Za-z0-9]{2,5}$/;

/** Seconds an invite's card is reused: a link can be cancelled or used up. */
export const INVITE_CACHE = 300;

const guildPath = (tag: string) => `/api/guilds/${tag.toUpperCase()}`;

async function readGuild(tag: string | undefined): Promise<GuildDetail | null> {
	if (!(tag && TAG_RE.test(tag))) {
		return null;
	}
	const detail = await cardRead<GuildDetail>(guildPath(tag));
	return detail?.guild ? detail : null;
}

/** /guilds/[tag] */
export async function loadGuild(tag: string | undefined): Card {
	const detail = await readGuild(tag);
	return detail && guildCard(detail);
}

/** /guilds/[tag]/activity: the public lines only, as for any visitor. */
export async function loadGuildLog(tag: string | undefined): Card {
	const detail = await readGuild(tag);
	if (!detail) {
		return null;
	}
	const log = await cardRead<GuildActivity>(
		`${guildPath(detail.guild.tag)}/activity`
	);
	return guildLogCard(detail, log?.items ?? []);
}

/**
 * /guilds/[tag]/results: the guild's public season numbers. The closed
 * week's results are for its members, so they are never read here.
 */
export async function loadGuildResults(tag: string | undefined): Card {
	const detail = await readGuild(tag);
	return detail && guildResultsCard(detail);
}

/** /guilds/invite/[code]: an invite that still works. */
export async function loadGuildInvite(code: string | undefined): Card {
	const parsed = guildLinkCodeSchema.safeParse(code);
	if (!parsed.success) {
		return null;
	}
	const link = await cardRead<GuildLinkPreview>(
		`/api/guilds/invite-links/${parsed.data}`,
		INVITE_CACHE
	);
	return link?.guild ? guildInviteCard(link, Date.now()) : null;
}

/**
 * What a news bot's page shares (#435): its card and its search text. Pure;
 * load-bot.ts reads the data. A bot's profile is public as a whole; the card
 * leaves its headlines out, they are others' words.
 */
import { plainText } from "@hype/contracts/colour-codes";

import {
	displayHost,
	storedPicture,
} from "@/components/social/news/news-logic";
import type { BotProfile } from "@/components/social/news/types";
import { formatNumber } from "@/lib/format";
import { absoluteUrl, describe } from "@/lib/seo";
import { monthYear, plural } from "@/lib/seo-schema-social";

import type { DetailCardModel } from "./detail-card";

type Facts = NonNullable<DetailCardModel["facts"]>;

/** Profile addresses are lower-case words joined by hyphens (the server's rule). */
export const BOT_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const nameOf = ({ bot }: BotProfile): string => plainText(bot.name).trim();

/** What it does: its own description, else where its headlines come from. */
function aboutOf({ about, siteUrl }: BotProfile): string {
	const words = plainText(about).trim();
	const host = displayHost(siteUrl);
	return words || (host ? `Headlines from ${host}.` : "");
}

/** Only what is known: no posts yet and no daily limit are left out. */
function factsOf({ dailyCap, firstPostAt, postCount }: BotProfile): Facts {
	const facts: Facts = [];
	if (postCount > 0) {
		facts.push({ label: "Posts", value: formatNumber(postCount) });
	}
	if (dailyCap > 0) {
		facts.push({ label: "A day at most", value: formatNumber(dailyCap) });
	}
	const first = monthYear(firstPostAt);
	if (first) {
		facts.push({ label: "First post", value: first });
	}
	return facts;
}

/** /bots/[slug] */
export function botCard(profile: BotProfile): DetailCardModel {
	const { picture } = profile.bot;
	const stored = storedPicture(picture);
	const name = nameOf(profile);
	return {
		alt: `${name}, a news bot on titan.tf`,
		art: {
			caption: displayHost(profile.siteUrl) ?? undefined,
			kind: "avatar",
			// The API serves it, so the card reads it from the site's address.
			src: stored && absoluteUrl(stored),
		},
		facts: factsOf(profile),
		kind: "News bot",
		text: aboutOf(profile) || null,
		title: name,
	};
}

/** Title and description of /bots/[slug]. */
export function botSeo(profile: BotProfile): {
	description: string;
	title: string;
} {
	const { firstPostAt, postCount } = profile;
	const name = nameOf(profile);
	const first = monthYear(firstPostAt);
	const since = first ? ` since ${first}` : "";
	const posts = postCount > 0 ? `: ${plural(postCount, "post")}${since}` : "";
	return {
		description: describe(
			`${name}, a news bot on titan.tf${posts}. ${aboutOf(profile)}`
		),
		title: `${name} (news bot)`,
	};
}

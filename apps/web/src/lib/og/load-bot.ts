/**
 * The share card of a news bot (#435), read without a session. Null when
 * there is no such bot.
 */
import type { BotProfile } from "@/components/social/news/types";

import { BOT_SLUG_RE, botCard } from "./bot-model";
import type { DetailCardModel } from "./detail-card";
import { cardRead } from "./read";
import { CARD_CACHE } from "./theme";

export async function loadBot(
	slug: string | undefined
): Promise<DetailCardModel | null> {
	if (!(slug && BOT_SLUG_RE.test(slug))) {
		return null;
	}
	const profile = await cardRead<BotProfile>(
		`/api/social/bots/${slug}`,
		CARD_CACHE.post
	);
	return profile?.bot ? botCard(profile) : null;
}

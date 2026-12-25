// Resolve display info (name, avatar, level, badge) for steamIds.
import type { ChatAuthor } from "@hype/contracts/chat";
import { plusBeside } from "../core/badges";
import { loadUserCards } from "../core/user-cards";
import { badgeFor, levelBucket } from "./format";

export type { ChatAuthor } from "@hype/contracts/chat";

const HEX_COLOR_RE = /^[0-9a-f]{3,8}$/i;

const unknownAuthor = (steamId: string): ChatAuthor => ({
	avatar: "",
	badge: null,
	level: 1,
	levelBucket: 0,
	name: "Unknown",
	nameColor: "",
	steamId,
	userId: null,
});

/**
 * The author of a stored line. Someone writing from Discord who is not shown
 * as a player (titantf/titan#194) goes by their name and username there.
 */
export function authorOfRow(
	authors: ReadonlyMap<string, ChatAuthor>,
	row: {
		discordName?: string | null;
		discordUsername?: string | null;
		steamId: string;
	}
): ChatAuthor {
	const author = authors.get(row.steamId) ?? unknownAuthor(row.steamId);
	return row.discordName && author.userId === null
		? {
				...author,
				...(row.discordUsername
					? { discordUsername: row.discordUsername }
					: {}),
				name: row.discordName,
			}
		: author;
}

/** steamId → author, for every id given (unknown players get a placeholder). */
export async function loadAuthors(
	steamIds: Iterable<string>
): Promise<Map<string, ChatAuthor>> {
	const ids = [...new Set(steamIds)];
	const cards = await loadUserCards(ids, { by: "steamId" });
	const result = new Map<string, ChatAuthor>();
	const now = new Date();
	for (const id of ids) {
		const card = cards.get(id);
		if (!card) {
			result.set(id, unknownAuthor(id));
			continue;
		}
		const nameColor = card.nameColor.replace("#", "");
		const badge = badgeFor({
			now,
			plusUntil: card.plusUntil,
			// Undercover staff (#1242) show no staff badge.
			role: card.undercover ? null : card.roleRaw,
			steamId: card.steamId,
		});
		result.set(id, {
			avatar: card.avatar,
			badge,
			birthday: card.birthday,
			contributor: card.contributor ?? null,
			flair: card.flair,
			guild: card.guild ?? null,
			level: card.level,
			levelBucket: levelBucket(card.level),
			name: card.name,
			nameColor: HEX_COLOR_RE.test(nameColor) ? nameColor : "",
			...plusBeside(badge, card.plus),
			rainbowName: card.rainbowName,
			rebirths: card.rebirths,
			steamId: card.steamId,
			tags: card.tags,
			title: card.title,
			userId: card.userId,
		});
	}
	return result;
}

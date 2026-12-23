// The real levels behind the "Show level" style (#1678): the owner's level in
// the role or the medal an item stands for, always read live from where that
// level is kept. Never the random level of a copy (#851) and never a level
// added up over roles (#265).
//
// Every reader of a styled copy asks here for exactly the pairs it needs (one
// owner, one source), so a level nobody shows is never read: one or two
// queries per source for all its owners together. The levels of a medal are
// read per player and only then, by the same read as their profile.
import type { StyleLevelSource } from "@hype/contracts/item-styles";
import { roleLevelOf } from "@hype/contracts/role-levels";
import { mongoose, ProfileModel } from "@hype/db";

import { adminBadgesFor } from "../admin-xp/badge";
import { contributorLevelHolders } from "../titles/contributor-level-titles";
import { donorLevelHolders } from "../titles/donor-level-titles";
import { handSetLevels } from "../titles/role-level-rows";
import {
	countedLevels,
	TITLE_LEVEL_ROLES,
	type TitleLevelRole,
} from "../titles/role-levels";

type ObjectId = mongoose.Types.ObjectId;

/** One level to read: of whom and in what. */
export interface StyleLevelWant {
	source: StyleLevelSource;
	userId: string;
}

/** The level of one want, null for none. */
export type StyleLevels = (
	userId: unknown,
	source: StyleLevelSource | null
) => number | null;

/** user id → level, of one source. */
type Levels = Map<string, number>;

const MEDAL_SOURCES = ["career", "season", "items", "cards"] as const;
type MedalSource = (typeof MEDAL_SOURCES)[number];

const isMedalSource = (source: StyleLevelSource): source is MedalSource =>
	(MEDAL_SOURCES as readonly string[]).includes(source);

const isRoleSource = (source: StyleLevelSource): source is TitleLevelRole =>
	(TITLE_LEVEL_ROLES as readonly string[]).includes(source);

const wantKey = (userId: unknown, source: StyleLevelSource): string =>
	`${source}:${String(userId)}`;

const toIds = (userIds: Iterable<string>): ObjectId[] =>
	[...userIds].map((id) => new mongoose.Types.ObjectId(id));

/** The level at the end of a role title key: "donor.3" is 3, "contributor" 1. */
const keyLevel = (key: string): number => Number(key.split(".")[1] ?? 1);

/** The highest level of each holder of a level title. */
function holderLevels(
	holders: readonly (readonly [ObjectId, string])[]
): Levels {
	const levels: Levels = new Map();
	for (const [userId, key] of holders) {
		const id = String(userId);
		levels.set(id, Math.max(levels.get(id) ?? 0, keyLevel(key)));
	}
	return levels;
}

async function adminLevels(userIds: Set<string>): Promise<Levels> {
	// The profile shows a staff member's level to everyone as well (#1203).
	const badges = await adminBadgesFor([...userIds], { viewerIsStaff: true });
	return new Map(
		[...badges].flatMap(([id, badge]) =>
			badge.level ? [[id, badge.level] as const] : []
		)
	);
}

/** Hero, YouTube and Twitch levels: what titan counts, or staff's if higher. */
async function roleLevels(
	wanted: Map<TitleLevelRole, Set<string>>
): Promise<[TitleLevelRole, Levels][]> {
	if (wanted.size === 0) {
		return [];
	}
	const everyone = new Set([...wanted.values()].flatMap((ids) => [...ids]));
	const counted = await countedLevels(toIds(everyone));
	return await Promise.all(
		[...wanted].map(
			async ([role, userIds]): Promise<[TitleLevelRole, Levels]> => {
				const byHand = await handSetLevels(role, toIds(userIds));
				return [
					role,
					new Map(
						[...userIds].map((id) => [
							id,
							roleLevelOf(counted[role].get(id), byHand.get(id)),
						])
					),
				];
			}
		)
	);
}

/** The levels behind the medals of one player, as their profile counts them. */
async function medalLevelsOf(
	userId: string
): Promise<Record<MedalSource, number | null> | null> {
	const profile = await ProfileModel.findOne(
		{ userId: new mongoose.Types.ObjectId(userId) },
		{ steamId: 1 }
	).lean<{ steamId?: string | null }>();
	if (!profile?.steamId) {
		return null;
	}
	// Loaded here: that read reaches the inventory queries, which read this file.
	const { playerLevelsFor } = await import("../social/player-levels");
	const { body } = await playerLevelsFor(profile.steamId, {
		id: userId,
		name: "",
		role: null,
	});
	return {
		cards: body.cards?.level ?? null,
		// A rebirth starts the shown level again; the medals count all XP.
		career: body.careerLifetime ?? body.career,
		items: body.items?.level ?? null,
		season: body.season,
	};
}

/** Read the levels of `wants`, each source once for all its owners. */
export async function readStyleLevels(
	wants: Iterable<StyleLevelWant>
): Promise<StyleLevels> {
	const bySource = new Map<StyleLevelSource, Set<string>>();
	for (const { source, userId } of wants) {
		if (mongoose.isValidObjectId(userId)) {
			const owners = bySource.get(source) ?? new Set<string>();
			bySource.set(source, owners.add(userId));
		}
	}
	const found = new Map<string, number>();
	const keep = (source: StyleLevelSource, levels: Levels) => {
		for (const [userId, level] of levels) {
			found.set(wantKey(userId, source), level);
		}
	};
	const of = (source: StyleLevelSource) => bySource.get(source);
	const admins = of("admin");
	const contributors = of("contributor");
	const donors = of("donor");
	const roles = new Map(
		[...bySource].flatMap(([source, ids]) =>
			isRoleSource(source) ? [[source, ids] as const] : []
		)
	);
	const medals = [...bySource].flatMap(([source, ids]) =>
		isMedalSource(source) ? [[source, ids] as const] : []
	);
	const medalOwners = new Set(medals.flatMap(([, ids]) => [...ids]));
	const [admin, contributor, donor, role, medal] = await Promise.all([
		admins ? adminLevels(admins) : null,
		contributors ? contributorLevelHolders(toIds(contributors)) : null,
		donors ? donorLevelHolders(toIds(donors)) : null,
		roleLevels(roles),
		Promise.all(
			[...medalOwners].map(
				async (userId) => [userId, await medalLevelsOf(userId)] as const
			)
		),
	]);
	keep("admin", admin ?? new Map());
	keep("contributor", holderLevels(contributor ?? []));
	keep("donor", holderLevels(donor ?? []));
	for (const [source, levels] of role) {
		keep(source, levels);
	}
	const medalLevels = new Map(medal);
	for (const [source, ids] of medals) {
		for (const userId of ids) {
			const level = medalLevels.get(userId)?.[source];
			if (level) {
				found.set(wantKey(userId, source), level);
			}
		}
	}
	return (userId, source) =>
		(source && found.get(wantKey(userId, source))) || null;
}

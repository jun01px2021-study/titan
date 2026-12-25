// Career titles (#756): Phoenix, Eternal and Immortal for 10, 25 and 50
// rebirths, and one title per prestige metal from lifetime level 1,201
// (@hype/contracts/career-titles). A player holds every one they reached and
// nothing here equips one.
//
// ./role-sync.ts hands them out at its 15-minute run; this file says who
// should hold which. Both numbers only go up, so a title is taken back only
// when staff take the XP away. Players who got there before the titles
// existed get theirs in a one-time silent backfill of its own
// (CAREER_TITLE_BACKFILL_ID): no "New title" notice.
import {
	CAREER_TITLES,
	type CareerTitleKey,
	careerTitlesOf,
	PRESTIGE_FROM_LEVEL,
} from "@hype/contracts/career-titles";
import { type mongoose, ProfileModel } from "@hype/db";

import { calculateLevel, xpForLevel } from "../core/level";
import type { TitleDefinitionInput } from "./grants";

type ObjectId = mongoose.Types.ObjectId;

/** Every career title's key: rebirths, then prestige, lowest first. */
export const CAREER_TITLE_KEYS: readonly CareerTitleKey[] = CAREER_TITLES.map(
	(title) => title.key
);

/** The career title items. */
export const CAREER_TITLE_DEFINITIONS: readonly TitleDefinitionInput[] =
	CAREER_TITLES.map(({ color, key, name }) => ({ color, key, text: name }));

/** `data_migrations` marker of the career titles' one-time backfill. */
export const CAREER_TITLE_BACKFILL_ID = "titles-career-backfill";

/**
 * The lifetime XP under which nobody holds a career title: the first prestige
 * level. Ten rebirths use up far more XP than that (tested), so one read over
 * the `score` index finds the holders of both kinds.
 */
export const CAREER_TITLE_MIN_XP = xpForLevel(PRESTIGE_FROM_LEVEL);

interface CareerRow {
	rebirth?: { count?: number } | null;
	score?: number;
	userId: ObjectId;
}

/** Each career title with a player who should hold it, or only of `only`. */
export async function careerTitleHolders(
	only?: ObjectId[]
): Promise<(readonly [ObjectId, CareerTitleKey])[]> {
	const rows = await ProfileModel.find(
		{
			score: { $gte: CAREER_TITLE_MIN_XP },
			...(only ? { userId: { $in: only } } : {}),
		},
		{ "rebirth.count": 1, score: 1, userId: 1 }
	).lean<CareerRow[]>();
	return rows.flatMap((row) =>
		careerTitlesOf({
			lifetimeLevel: calculateLevel(row.score ?? 0),
			rebirths: row.rebirth?.count ?? 0,
		}).map((title) => [row.userId, title.key] as const)
	);
}

/**
 * Awards players give to an activity post or a forum thread (#172). The one
 * list the server charges by and every page draws from, cheapest first. Import
 * free, so client components can use it; the request shapes are in
 * ./post-extras.
 */
export const AWARDS = [
	{ gems: 50, id: "nice", name: "Nice" },
	{ gems: 100, id: "helpful", name: "Helpful" },
	{ gems: 250, id: "funny", name: "Funny" },
	{ gems: 500, id: "brilliant", name: "Brilliant" },
	{ gems: 1000, id: "legendary", name: "Legendary" },
] as const;

export type Award = (typeof AWARDS)[number];
export type AwardId = Award["id"];

export const AWARD_IDS: readonly AwardId[] = AWARDS.map((award) => award.id);

/** How often a post or thread got one award. */
export interface AwardCount {
	award: AwardId;
	count: number;
}

/** Rows per page of the list of who gave awards. */
export const AWARD_GIVERS_PAGE = 30;

/** The award of an id; undefined for one the list does not have. */
export const awardOf = (id: string): Award | undefined =>
	AWARDS.find((award) => award.id === id);

/** All awards together. */
export const awardTotal = (counts: readonly AwardCount[]): number =>
	counts.reduce((sum, { count }) => sum + count, 0);

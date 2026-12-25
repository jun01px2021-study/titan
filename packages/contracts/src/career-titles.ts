/**
 * Career titles (#756): what a player can wear for rebirths and for prestige,
 * the career steps from lifetime level 1,201. A player holds every title they
 * reached, for good, and picks which one to wear. The names do not say
 * "rebirth" or a rebirth number: a name shows only the plain level (#1916).
 *
 * The server hands them out by key (services/titles/career-titles.ts), also
 * to players who got there before the titles existed; the rebirth page and
 * the docs list the same ones. Import free: ./title-keys.ts imports this.
 */

export type CareerTitleKind = "prestige" | "rebirth";
export type CareerTitleKey = `${CareerTitleKind}.${number}`;

export interface CareerTitle {
	/** "RRGGBB", light enough for the game chat. */
	color: string;
	/** Rebirths done, or the lifetime level, that brings it. */
	from: number;
	key: CareerTitleKey;
	kind: CareerTitleKind;
	/** The words worn beside a name. */
	name: string;
}

export interface PrestigeTitle extends CareerTitle {
	kind: "prestige";
	metal: string;
}

/** The titles of the rebirth milestones, lowest first. */
export const REBIRTH_TITLES: readonly CareerTitle[] = [
	{
		color: "FF9A4D",
		from: 10,
		key: "rebirth.10",
		kind: "rebirth",
		name: "Phoenix",
	},
	{
		color: "C79BFF",
		from: 25,
		key: "rebirth.25",
		kind: "rebirth",
		name: "Eternal",
	},
	{
		color: "FF7F8E",
		from: 50,
		key: "rebirth.50",
		kind: "rebirth",
		name: "Immortal",
	},
];

/** The first lifetime level of prestige. */
export const PRESTIGE_FROM_LEVEL = 1201;
/** Lifetime levels between two prestige medals. */
export const PRESTIGE_STEP_LEVELS = 100;
/** Medals (stars) of each metal. */
export const PRESTIGE_STARS = 5;

const METALS = [
	["Bronze", "DE9A62"],
	["Silver", "C9D3DC"],
	["Gold", "F2C14E"],
	["Platinum", "8FE0D2"],
	["Diamond", "86C9FF"],
] as const;

/** One title per prestige metal, lowest first. */
export const PRESTIGE_TITLES: readonly PrestigeTitle[] = METALS.map(
	([metal, color], i): PrestigeTitle => ({
		color,
		from: PRESTIGE_FROM_LEVEL + i * PRESTIGE_STARS * PRESTIGE_STEP_LEVELS,
		key: `prestige.${i + 1}`,
		kind: "prestige",
		metal,
		name: `${metal} Veteran`,
	})
);

export const CAREER_TITLES: readonly CareerTitle[] = [
	...REBIRTH_TITLES,
	...PRESTIGE_TITLES,
];

const BY_KEY: ReadonlyMap<string, CareerTitle> = new Map(
	CAREER_TITLES.map((title) => [title.key, title])
);

/** The career title with `key`, or null. */
export const careerTitle = (key: string): CareerTitle | null =>
	BY_KEY.get(key) ?? null;

/** Every career title a player holds, lowest first, rebirths before prestige. */
export const careerTitlesOf = ({
	lifetimeLevel,
	rebirths,
}: {
	lifetimeLevel: number;
	rebirths: number;
}): CareerTitle[] =>
	CAREER_TITLES.filter(
		(title) =>
			(title.kind === "rebirth" ? rebirths : lifetimeLevel) >= title.from
	);

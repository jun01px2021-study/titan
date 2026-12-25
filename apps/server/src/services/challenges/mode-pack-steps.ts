// What a game mode's campaign is made of (titantf/titan#1977), and the helpers
// that ./mode-packs-rounds.ts and ./mode-packs-data.ts write them with.
import {
	campaignModes,
	MODE_CAMPAIGNS,
	type ModeCampaignId,
} from "@hype/contracts/mode-titles";
import type { LawFilter } from "@hype/game-contract";

export interface ModeStep {
	description: string;
	filter: LawFilter;
	/** `Challenge.stepKey`: "mode/dodgeball/deflect". */
	key: string;
	/** The code the game server reports (LawModule.code). */
	module: string;
	name: string;
	points: number;
}

export interface ModePack {
	description: string;
	id: ModeCampaignId;
	/** `ChallengeSet.seasonKey`. */
	key: string;
	/** Its maps' names start like this, whatever group they are in. */
	mapPrefix?: string;
	name: string;
	/** The map whose cover is the campaign's picture. */
	pictureMap: string;
	steps: ModeStep[];
	title: { color: string; text: string };
}

export const MODE_PACK_XP = 20_000;
export const MODE_PACK_GEMS = 1000;
export const MODE_CATEGORY = "Game Modes";
/** How the step key of every campaign here starts. */
export const MODE_STEP_PREFIX = "mode/";

export interface Goal {
	description: string;
	module: string;
	name: string;
	points: number;
	/** What the goal asks on top of the mode. */
	rule?: Omit<LawFilter, "gamemodes" | "v">;
	slug: string;
}

const COUNTS = ["", "", "", "", "four", "five", "six", "seven"] as const;

export function modePack({
	about,
	goals,
	id,
	...rest
}: Pick<ModePack, "id" | "mapPrefix" | "pictureMap" | "title"> & {
	about: string;
	goals: Goal[];
}): ModePack {
	const { campaign } = MODE_CAMPAIGNS[id];
	const any = campaignModes(id);
	return {
		...rest,
		description: `${about} Finish all ${COUNTS[goals.length]} for 20,000 XP, 1,000 Gems and the title ${rest.title.text}.`,
		id,
		key: `mode-${id}`,
		name: campaign,
		steps: goals.map(({ rule, slug, ...goal }) => ({
			...goal,
			filter: { ...rule, gamemodes: { any }, v: 1 },
			key: `${MODE_STEP_PREFIX}${id}/${slug}`,
		})),
	};
}

/** On the maps whose name holds `pattern`, whatever their version. */
export const onMap = (pattern: string): Goal["rule"] => ({
	maps: { any: [{ caseSensitive: false, match: "contains", pattern }] },
});
/** Counts once for every `points` points in one round. */
export const inOneRound = (points: number): Goal["rule"] => ({
	streak: { kind: "oneround", max: points - 1 },
});
/** Counts once for every `points` points within `seconds`. */
export const within = (points: number, seconds: number): Goal["rule"] => ({
	timer: { count: points - 1, seconds },
});

// The public MvM challenge pages (titantf/titan#435): one page per challenge
// pack at /challenges/<slug>, read from the game contract's catalogue (the
// same list the server accepts completions from), so a challenge added there
// shows here with the next build.
import {
	MVM_CHALLENGE_PACKS,
	MVM_CHALLENGE_WIN_XP,
	MVM_CHALLENGE_XP,
	type MvmChallengeDef,
	type MvmChallengePack,
	type MvmChallengePackId,
} from "@hype/game-contract";
import type { Metadata, Route } from "next";

import { pageMetadata } from "@/lib/seo";

export interface PageCopy {
	/** The line under the page title. */
	lead: string;
	/** What else decides whether a run counts, shown with the intro. */
	note?: string;
	pack: MvmChallengePackId;
}

/**
 * Slug to pack. The slugs are also in MVM_CHALLENGE_SLUGS
 * (lib/legacy-redirects-contracts.ts, which cannot import) and the sitemap's
 * SECTION_EXTRAS (lib/seo-sitemap.ts); the redirect test keeps the first in
 * step.
 */
export const MVM_CHALLENGE_PAGES = {
	"30-waves": {
		lead: "Bonus goals on the 30-wave missions and the milestones they share. Play them with your team for extra XP.",
		note: "A run that starts past wave 1 or skips a wave does not count for the full-run challenges or the wave milestones.",
		pack: "wave30",
	},
	"machine-attacks": {
		lead: "Bonus goals on every Machine Attacks mission, with the win condition of each. Play them with your team for extra XP.",
		pack: "ma",
	},
} as const satisfies Record<string, PageCopy>;

export type MvmChallengeSlug = keyof typeof MVM_CHALLENGE_PAGES;

/** A page's copy and pack. */
export const pageCopy = (slug: MvmChallengeSlug): PageCopy =>
	MVM_CHALLENGE_PAGES[slug];

export const mvmChallengePath = (slug: string): Route =>
	`/challenges/${slug}` as Route;

/** The pack shown on a page. */
export const packOf = (slug: MvmChallengeSlug): MvmChallengePack =>
	MVM_CHALLENGE_PACKS[pageCopy(slug).pack];

/** The page's title: "Machine Attacks challenges". */
export const pageTitle = (slug: MvmChallengeSlug) =>
	`${packOf(slug).name} challenges`;

/**
 * Base XP of one completion, as the server pays it
 * (apps/server/src/services/game/presentation-gamemodes/mvm-challenges.ts):
 * a win condition pays the win XP, and so does the one challenge the server
 * awards by itself (30 Waves' Adventurer).
 */
export const challengeXp = (def: MvmChallengeDef): number =>
	def.win || def.auto ? MVM_CHALLENGE_WIN_XP : MVM_CHALLENGE_XP;

/** Win conditions first; the rest keep catalogue order (sort is stable). */
const rank = (def: MvmChallengeDef) => (def.win ? 0 : 1);

export interface MissionView {
	challenges: { def: MvmChallengeDef; id: string }[];
	id: string;
	/** Map name prefixes the mission is played on (any version). */
	maps: readonly string[];
	name: string;
}

/** The pack's missions in catalogue order. */
export function missionsOf(slug: MvmChallengeSlug): MissionView[] {
	return Object.entries(packOf(slug).missions).map(([id, mission]) => ({
		challenges: Object.entries(mission.challenges)
			.map(([key, def]) => ({ def, id: key }))
			.sort((a, b) => rank(a.def) - rank(b.def)),
		id,
		maps: mission.maps,
		name: mission.name,
	}));
}

interface PackCounts {
	challenges: number;
	missions: number;
}

/** How many missions and challenges the pack has. */
export function packCounts(slug: MvmChallengeSlug): PackCounts {
	const missions = missionsOf(slug);
	return {
		challenges: missions.reduce((n, m) => n + m.challenges.length, 0),
		missions: missions.length,
	};
}

/** Title, description (from the catalogue's counts) and canonical path. */
export function mvmChallengeMetadata(slug: MvmChallengeSlug): Metadata {
	const { name } = packOf(slug);
	const { challenges, missions } = packCounts(slug);
	return pageMetadata({
		description: `Every ${name} challenge on Titan's MvM servers, ${challenges} across ${missions} missions: what each one asks, which one is the win condition and the XP it pays.`,
		path: mvmChallengePath(slug),
		title: pageTitle(slug),
	});
}

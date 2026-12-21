// MvM mission challenges (#934 Machine Attacks, #950 30 Waves): data-driven
// bonus goals that titan-mvm-challenges detects from each map's
// `game/custom/mvm/challenges/<map>.cfg`. A completed challenge is reported
// once per run as `mvm.challenge.complete`; the server records it per player
// (the profile checklist) and grants challenge XP through the reward kernel,
// capped per player and hour. Challenges never change the MvM round result.
//
// The catalogue below is the website's checklist and the server's allow-list.
// Every challenge in a map config must be listed here with the same name
// (mvm-challenges.test.ts checks both ways), so adding a challenge is a config
// line plus a catalogue line, never a plugin change.
import { z } from "zod";

import { SteamId64 } from "../../common";
import { defineEvent } from "../../registry";
import { WAVE30_MISSIONS } from "./mvm-challenges-30wave";
import { MA_MISSIONS } from "./mvm-challenges-ma";

export interface MvmChallengeDef {
	/** Awarded by the server from other completions, never by a map config. */
	auto?: boolean;
	desc: string;
	name: string;
	/** The mission's win condition: a bonus win on top of finishing the map. */
	win?: boolean;
}

export interface MvmChallengeMission {
	challenges: Readonly<Record<string, MvmChallengeDef>>;
	/** Map name prefixes this mission is played on (any version). */
	maps: readonly string[];
	name: string;
}

export interface MvmChallengePack {
	missions: Readonly<Record<string, MvmChallengeMission>>;
	name: string;
}

export const MVM_CHALLENGE_PACKS = {
	ma: { missions: MA_MISSIONS, name: "Machine Attacks" },
	wave30: { missions: WAVE30_MISSIONS, name: "30 Waves" },
} as const satisfies Record<string, MvmChallengePack>;

export type MvmChallengePackId = keyof typeof MVM_CHALLENGE_PACKS;
export const MVM_CHALLENGE_PACK_IDS = Object.keys(
	MVM_CHALLENGE_PACKS
) as MvmChallengePackId[];

/** Base XP of a challenge and of a win condition. */
export const MVM_CHALLENGE_XP = 150;
export const MVM_CHALLENGE_WIN_XP = 400;
/** Challenge rewards per player and hour (completions beyond it are recorded, not paid). */
export const MVM_CHALLENGE_REWARDS_PER_HOUR = 6;

/** The challenge, or null when the pack, mission or id is unknown. */
export function mvmChallenge(
	pack: string,
	mission: string,
	challenge: string
): MvmChallengeDef | null {
	const p = (MVM_CHALLENGE_PACKS as Record<string, MvmChallengePack>)[pack];
	return p?.missions[mission]?.challenges[challenge] ?? null;
}

const Key = z.string().regex(/^[a-z0-9_]{1,48}$/, "Invalid key");

export const mvmChallengeComplete = defineEvent({
	class: "value",
	description:
		"An MvM mission challenge (#934, #950) was completed: every listed RED player gets it on their checklist and the challenge XP through the reward kernel (win conditions pay more), capped per player and hour. Unknown pack / mission / challenge ids are rejected.",
	domain: "presentation-gamemodes",
	emitters: ["titan-mvm-challenges"],
	limits: { perServerPerMinute: 20 },
	payload: z.object({
		challenge: Key,
		map: z.string().min(1).max(128),
		mission: Key,
		pack: z.enum(MVM_CHALLENGE_PACK_IDS as [MvmChallengePackId]),
		players: z.array(SteamId64).min(1).max(100),
	}),
	referencedPlayers: (p) => p.players,
	result: z.object({
		capped: z.array(z.string()),
		first: z.array(z.string()),
		rewarded: z.array(z.string()),
		xp: z.number().int(),
	}),
	serverScoped: true,
	type: "mvm.challenge.complete",
});

/** One player's completed challenges (`GET /profiles/:key/mvm-challenges`). */
export const MvmChallengeProgress = z.object({
	completed: z.array(
		z.object({
			at: z.string(),
			challenge: z.string(),
			count: z.number().int(),
			mission: z.string(),
			pack: z.string(),
		})
	),
});
export type MvmChallengeProgress = z.infer<typeof MvmChallengeProgress>;

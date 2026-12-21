// MvM mission challenges (#934 Machine Attacks, #950 30 Waves):
// `mvm.challenge.complete` puts the challenge on every listed player's
// checklist (`GameMvmChallenge`) and grants the challenge XP through the
// reward kernel, capped per player and UTC hour (`GameMvmChallengeHourly`).
// Finishing the fifth Adventure episode also awards the 30 Waves
// `all_adventures` milestone. The round result is never touched.
import { GameMvmChallengeHourlyModel, GameMvmChallengeModel } from "@hype/db";
import {
	MVM_CHALLENGE_REWARDS_PER_HOUR,
	MVM_CHALLENGE_WIN_XP,
	MVM_CHALLENGE_XP,
	type MvmChallengeProgress,
	mvmChallenge,
	WAVE30_ADVENTURES,
} from "@hype/game-contract";

import type { EventCtx } from "../core/registry";
import { type Player, playerBySteamId, unique } from "./common";

const MILLI = 1000;

interface Payload {
	challenge: string;
	map: string;
	mission: string;
	pack: string;
	players: string[];
}

interface Outcome {
	capped: string[];
	first: string[];
	rewarded: string[];
	xp: number;
}

/** Record one completion; true when it is the player's first. */
async function record(
	ctx: EventCtx,
	player: Player,
	key: { challenge: string; mission: string; pack: string },
	map: string
): Promise<boolean> {
	const prev = await GameMvmChallengeModel.findOneAndUpdate(
		{ ...key, steamId: player.steamId },
		{
			$inc: { count: 1 },
			$set: { lastAt: ctx.receivedAt, map },
			$setOnInsert: { firstAt: ctx.receivedAt, userId: player.userId },
		},
		{ session: ctx.session, upsert: true }
	).lean();
	return prev === null;
}

/** Take one reward from the player's hourly allowance; false when it is spent. */
async function takeHourly(ctx: EventCtx, steamId: string): Promise<boolean> {
	const hour = ctx.receivedAt.toISOString().slice(0, 13);
	const row = await GameMvmChallengeHourlyModel.findOne(
		{ hour, steamId },
		{ rewards: 1 },
		{ session: ctx.session }
	).lean<{ rewards?: number }>();
	if ((row?.rewards ?? 0) >= MVM_CHALLENGE_REWARDS_PER_HOUR) {
		return false;
	}
	await GameMvmChallengeHourlyModel.updateOne(
		{ hour, steamId },
		{ $inc: { rewards: 1 }, $setOnInsert: { hour, steamId } },
		{ session: ctx.session, upsert: true }
	);
	return true;
}

/** Whether the player has now finished every Adventure episode. */
async function finishedAllAdventures(
	ctx: EventCtx,
	steamId: string
): Promise<boolean> {
	const done = await GameMvmChallengeModel.countDocuments(
		{
			challenge: "finish",
			mission: { $in: WAVE30_ADVENTURES },
			pack: "wave30",
			steamId,
		},
		{ session: ctx.session }
	);
	return done >= WAVE30_ADVENTURES.length;
}

export async function applyMvmChallengeComplete(
	ctx: EventCtx,
	p: Payload
): Promise<Outcome> {
	const def = mvmChallenge(p.pack, p.mission, p.challenge);
	if (!def || def.auto) {
		return ctx.reject(
			"UNKNOWN_CHALLENGE",
			`Unknown challenge ${p.pack}/${p.mission}/${p.challenge}`
		);
	}
	const xp = def.win ? MVM_CHALLENGE_WIN_XP : MVM_CHALLENGE_XP;
	const out: Outcome = { capped: [], first: [], rewarded: [], xp };
	const key = { challenge: p.challenge, mission: p.mission, pack: p.pack };
	const adventure =
		p.pack === "wave30" &&
		p.challenge === "finish" &&
		WAVE30_ADVENTURES.includes(p.mission);
	for (const steamId of unique(p.players)) {
		// biome-ignore lint/performance/noAwaitInLoops: grants are ordered inside one transaction
		const player = await playerBySteamId(ctx, steamId);
		if (await record(ctx, player, key, p.map)) {
			out.first.push(steamId);
		}
		let bonus = 0;
		if (adventure && (await finishedAllAdventures(ctx, steamId))) {
			const milestone = {
				challenge: "all_adventures",
				mission: "milestones",
				pack: "wave30",
			};
			if (await record(ctx, player, milestone, p.map)) {
				bonus = MVM_CHALLENGE_WIN_XP;
			}
		}
		// The cap limits repeat farming; the one-time Adventurer bonus is paid anyway.
		let grant = xp + bonus;
		if (!(await takeHourly(ctx, steamId))) {
			out.capped.push(steamId);
			if (bonus === 0) {
				continue;
			}
			grant = bonus;
		}
		await ctx.rewards.grant(
			player.userId,
			[
				{
					baseMilliXp: grant * MILLI,
					kind: "xp",
					reason: "mvmChallenge",
				},
			],
			{ reason: ctx.type }
		);
		out.rewarded.push(steamId);
	}
	ctx.audit({ challenge: `${p.pack}/${p.mission}/${p.challenge}`, map: p.map });
	return out;
}

/** A player's completed challenges, newest first (profile checklist). */
export async function mvmChallengeProgress(
	steamId: string
): Promise<MvmChallengeProgress> {
	const rows = await GameMvmChallengeModel.find(
		{ steamId },
		{ challenge: 1, count: 1, lastAt: 1, mission: 1, pack: 1 }
	)
		.sort({ lastAt: -1 })
		.limit(500)
		.lean();
	return {
		completed: rows.map((r) => ({
			at: r.lastAt.toISOString(),
			challenge: r.challenge,
			count: r.count,
			mission: r.mission,
			pack: r.pack,
		})),
	};
}

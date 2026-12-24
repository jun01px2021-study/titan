// Novus MvM stats ingestion (new; §13 presentation-gamemodes): `mvm.wave`
// writes one `NovusWave` row per player of a finished wave, and
// `mvm.mission.complete` one `NovusMissionCompletion` row per player, both
// under the game's `NovusSession` (code = the plugin's `sessionKey`). The
// mission is resolved from the stats catalogue (`NovusMap` by name,
// `NovusMission` by popfile suffix); unknown missions are stored without one.
// A won wave also gets its stars, a completion its rating: stars, credit grade
// and bonus XP (#1483, ./mvm-star-times.ts and ./mvm-rating.ts).
// Times are in milliseconds from newer plugins (#1832), and a run with cheats or
// staff commands is saved as invalid (#1831, ./mvm-invalid.ts). Each row keeps the
// versions it was played on (#1845, ./mvm-versions.ts) and the server (#1893).
// Exactly-once comes from the event id: rows are only written by the event's
// transaction.
import {
	NovusMapModel,
	NovusMissionCompletionModel,
	NovusMissionModel,
	NovusSessionModel,
	NovusWaveModel,
} from "@hype/db";
import type { mvmMissionComplete, mvmWave } from "@hype/game-contract";
import type { z } from "zod";

import { loadProfileCards } from "../../core/user-cards";
import { shareMissionDone } from "../../social/moment-events-more";
import { missionNamed } from "../../stats/mission-records";
import type { EventCtx } from "../core/registry";
import type { ObjectId } from "../core/types";
import { dropMissionBlueprints } from "../economy/blueprint-drops";
import { judged } from "./mvm-invalid";
import { payRating, rateMission } from "./mvm-rating";
import { rateWave } from "./mvm-star-times";
import {
	bestMission,
	bestWave,
	isExact,
	isRecord,
	missionSeconds,
	runShare,
	toldBest,
	waveSeconds,
} from "./mvm-times";
import { countEarlierWaves } from "./mvm-valid-again";
import { versionFields, withVersions } from "./mvm-versions";

type WavePayload = z.infer<(typeof mvmWave)["payload"]>;
type MissionPayload = z.infer<(typeof mvmMissionComplete)["payload"]>;

/** `mvm_bigrock_advanced1` on `mvm_bigrock` → `advanced1` ('' = default mission). */
export function popfileSuffix(map: string, popfile: string): string {
	if (popfile === "" || popfile === map) {
		return "";
	}
	if (popfile.startsWith(`${map}_`)) {
		return popfile.slice(map.length + 1);
	}
	return popfile;
}

async function resolveMission(
	ctx: EventCtx,
	map: string,
	popfile: string
): Promise<ObjectId | null> {
	const mapDoc = await NovusMapModel.findOne(
		{ name: map },
		{ _id: 1 },
		{ session: ctx.session }
	).lean<{ _id: ObjectId }>();
	if (!mapDoc) {
		return null;
	}
	const mission = await NovusMissionModel.findOne(
		{ mapId: mapDoc._id, popfile: popfileSuffix(map, popfile) },
		{ _id: 1 },
		{ session: ctx.session }
	).lean<{ _id: ObjectId }>();
	return mission?._id ?? null;
}

/** The game's session (created by its first wave or completion). */
async function sessionFor(ctx: EventCtx, code: string): Promise<ObjectId> {
	const existing = await NovusSessionModel.findOne(
		{ code },
		{ _id: 1 },
		{ session: ctx.session }
	).lean<{ _id: ObjectId }>();
	if (existing) {
		return existing._id;
	}
	const [created] = await NovusSessionModel.create(
		[{ code, playedAt: ctx.occurredAt }],
		{ session: ctx.session }
	);
	if (!created) {
		return ctx.retry("SESSION_UNAVAILABLE");
	}
	return created._id as ObjectId;
}

/** What the times of a run compare within; TF2's own upgrades leave no value. */
const fieldOf = (p: MissionPayload | WavePayload, teamSize: number) => ({
	extendedUpgrades: p.extendedUpgrades || undefined,
	map: p.map,
	popfile: p.popfile,
	teamSize,
	x1000: p.x1000 ?? false,
});

/** The run modifiers a row keeps: none is left out. */
const modsOf = (p: { mods?: string[] }) =>
	p.mods?.length ? p.mods : undefined;

export async function applyMvmWave(ctx: EventCtx, payload: WavePayload) {
	const sent = withVersions(payload);
	const counts = judged(sent);
	const p = { ...sent, unranked: counts.unranked };
	const seconds = waveSeconds(p);
	const sessionId = await sessionFor(ctx, p.sessionKey);
	if (!counts.invalid) {
		await countEarlierWaves(ctx, sessionId);
	}
	const missionId = await resolveMission(ctx, p.map, p.popfile);
	const seen = new Set<string>();
	const players = p.players.filter((pl) => {
		if (seen.has(pl.steamId)) {
			return false;
		}
		seen.add(pl.steamId);
		return true;
	});
	const field = fieldOf(p, players.length);
	const best = await bestWave(ctx, field, p.wave);
	const { stars, times } = await rateWave(ctx, field, {
		...p,
		durationSec: seconds,
	});
	const rows = players.map((pl) => ({
		...field,
		...counts,
		...versionFields(p),
		assists: pl.assists,
		canteens: pl.canteens,
		cash: pl.cash,
		class: pl.class,
		classes: pl.classes?.length ? pl.classes : undefined,
		damage: pl.damage,
		deaths: pl.deaths,
		endTick: p.endTick,
		exact: isExact(p),
		giantDamage: pl.giantDamage,
		giantKills: pl.giantKills,
		healing: pl.healing,
		kills: pl.kills,
		missionId,
		mods: modsOf(p),
		playedAt: ctx.occurredAt,
		score: pl.score,
		serverId: ctx.server._id,
		sessionId,
		stars: stars ?? undefined,
		startTick: p.startTick,
		steamId: pl.steamId,
		success: p.success,
		tankDamage: pl.tankDamage,
		time: seconds,
		wave: p.wave,
	}));
	await NovusWaveModel.insertMany(rows, { session: ctx.session });
	ctx.audit({
		invalid: counts.invalid,
		map: p.map,
		sessionKey: p.sessionKey,
		stars,
		wave: p.wave,
	});
	return {
		...toldBest(best),
		missionId: missionId ? String(missionId) : null,
		record: p.success && isRecord({ seconds, unranked: p.unranked }, best),
		rows: rows.length,
		sessionId: String(sessionId),
		stars,
		times: times ?? [],
	};
}

/** The players who finish this mission by the rules for the first time. */
async function newToMission(
	ctx: EventCtx,
	p: MissionPayload,
	players: readonly string[]
): Promise<string[]> {
	if (ctx.server.trust === "dev" || p.unranked) {
		return [];
	}
	const before = await NovusMissionCompletionModel.distinct("steamId", {
		// A row from before the rules counts as finished too.
		$or: [{ unranked: "" }, { unranked: { $exists: false } }],
		map: p.map,
		popfile: p.popfile,
		steamId: { $in: players },
	}).session(ctx.session);
	const done = new Set(before.map(String));
	return players.filter((steamId) => !done.has(steamId));
}

/** Their first finish of the mission is a moment for the feed (#1739). */
async function shareFirstFinish(
	ctx: EventCtx,
	p: MissionPayload,
	steamIds: readonly string[]
): Promise<void> {
	if (steamIds.length === 0) {
		return;
	}
	const [mission, cards] = await Promise.all([
		missionNamed(p),
		loadProfileCards(steamIds, { by: "steamId", session: ctx.session }),
	]);
	for (const { userId } of cards.values()) {
		// biome-ignore lint/performance/noAwaitInLoops: a transaction runs one operation at a time
		await shareMissionDone(
			userId,
			{ ...mission, map: p.map },
			{ now: ctx.occurredAt, session: ctx.session }
		);
	}
}

export async function applyMvmMissionComplete(
	ctx: EventCtx,
	payload: MissionPayload
) {
	const sent = withVersions(payload);
	const counts = judged(sent);
	const p = { ...sent, unranked: counts.unranked };
	const sessionId = await sessionFor(ctx, p.sessionKey);
	if (!counts.invalid) {
		await countEarlierWaves(ctx, sessionId);
	}
	const players = [...new Set(p.players)];
	const share = await runShare(ctx, sessionId);
	const field = fieldOf(p, Math.max(share.teamSize, players.length));
	const seconds = missionSeconds(p);
	const best = await bestMission(ctx, field);
	const rating = await rateMission(ctx, field, p);
	// Before the rows: a player who has one for this run was paid already.
	const paid = await payRating(ctx, {
		p,
		players,
		rating,
		sessionId,
		waves: share.waves,
	});
	const blueprints = await dropMissionBlueprints(ctx, paid.keys());
	const firstTimers = await newToMission(ctx, p, players);
	await NovusMissionCompletionModel.insertMany(
		players.map((steamId) => ({
			...field,
			...counts,
			...versionFields(p),
			bonusXp:
				ctx.server.trust === "dev" ? undefined : (paid.get(steamId) ?? 0),
			completedAt: ctx.occurredAt,
			creditGrade: rating.grade ?? undefined,
			creditsAcquired: p.creditsAcquired,
			creditsDropped: p.creditsDropped,
			classes: share.classes.get(steamId),
			exact: isExact(p),
			fightTime: p.fightMs ? seconds : p.fightSec,
			mods: modsOf(p),
			serverId: ctx.server._id,
			sessionId,
			stars: rating.stars ?? undefined,
			starTimes: rating.times ?? undefined,
			steamId,
			time: seconds,
			waves: p.waves,
			wavesPlayed: share.waves.get(steamId) ?? 0,
		})),
		{ session: ctx.session }
	);
	await shareFirstFinish(ctx, p, firstTimers);
	ctx.audit({
		...(blueprints.length > 0 ? { blueprints } : {}),
		creditGrade: rating.grade,
		invalid: counts.invalid,
		map: p.map,
		paid: paid.size,
		sessionKey: p.sessionKey,
		stars: rating.stars,
		waves: p.waves,
	});
	return {
		...toldBest(best),
		blueprints,
		bonus: [...paid].map(([steamId, xp]) => ({ steamId, xp })),
		creditGrade: rating.grade,
		record: isRecord({ seconds, unranked: p.unranked }, best),
		rows: players.length,
		sessionId: String(sessionId),
		stars: rating.stars,
		times: rating.times ?? [],
	};
}

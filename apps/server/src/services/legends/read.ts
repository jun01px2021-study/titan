// Reads of Defeat the 7 Legends: the public hunt (GET /api/legends), the
// viewer's part (GET /api/legends/me), the admin view and what the game
// plugin needs (GET /api/game/v1/legends). Health counts pending deltas too,
// so a bar moves as soon as a hit is stored, before the fold runs. An awake
// legend carries its community fight (#775): phase, today's orders (with the
// ticks not folded yet) and the vote.
import { plainPlayerName } from "@hype/contracts/colour-codes";
import {
	LEGEND_COUNT,
	LEGEND_CREST_BANNER_ID,
	LEGEND_MODIFIER_INFO,
	LEGEND_MODIFIERS,
	LEGEND_NUMERALS,
	LEGEND_ORDER_CODES,
	LEGEND_ORDER_INFO,
	LEGEND_ORDER_STATUSES,
	LEGEND_PHASE_INFO,
	LEGEND_TOP_COUNT,
	type Legend,
	type LegendClass,
	type LegendFight,
	type LegendOrder,
	type LegendPower,
	type LegendsAdmin,
	type LegendsHunt,
	type LegendsMe,
	type LegendTeam,
	legendBannerId,
	legendModifierOf,
	legendOrderCodes,
	legendOrderDay,
	legendOrderDayEnd,
	legendPhaseOf,
	legendRotationAt,
	legendStatusAt,
	legendTierOf,
	legendVoteClosesAt,
	rotationTurnAt,
} from "@hype/contracts/legends-hunt";
import {
	FlairUnlockModel,
	LegendBossModel,
	LegendDamageModel,
	LegendNewsModel,
	LegendOrderModel,
	LegendOrderTickModel,
	LegendVoteModel,
	type mongoose,
} from "@hype/db";
import type { LegendsGameResponse } from "@hype/game-contract";

import { isFlagEnabled } from "../core/flags";
import { loadProfileCards } from "../core/user-cards";
import { legendVoteCounts } from "./fight";
import { pendingLegendDeltas } from "./fold";
import { gameTarget } from "./game-target";
import {
	gameEscortOf,
	gameLegendHeals,
	legendEscortOf,
	legendHealsOf,
	legendSabotageOf,
} from "./heal";
import { type HuntDoc, latestHunt } from "./roster";

type Id = mongoose.Types.ObjectId;

interface Item {
	defindex: number | null;
	name: string;
	paint?: number | null;
	style?: number | null;
	unusual?: number | null;
}

export interface BossDoc {
	_id: Id;
	art: string | null;
	beatenAt: Date | null;
	className: string | null;
	cosmetics: Item[];
	damage: number;
	escortHp?: number | null;
	escortMaxHp?: number | null;
	finalBlow: { steamId: string; userId: Id | null } | null;
	maxHealth: number;
	modifier?: string | null;
	name: string;
	phase?: string;
	power: string;
	powerText: string;
	robotHealth: number;
	sabotagedAt?: Date | null;
	slot: number;
	steamId: string;
	team: string;
	wakesAt: Date;
	weapons: Item[];
}

export async function bossesOf(huntId: Id): Promise<BossDoc[]> {
	return await LegendBossModel.find({ hunt: huntId })
		.sort({ slot: 1 })
		.lean<BossDoc[]>();
}

/** Pool left, counting what is not folded yet (0 once beaten). */
export function healthOf(boss: BossDoc, pending: number): number {
	if (boss.beatenAt) {
		return 0;
	}
	const damage = Math.min(boss.maxHealth, Math.max(0, boss.damage + pending));
	return Math.max(0, Math.round(boss.maxHealth - damage));
}

const numeralOf = (slot: number) => LEGEND_NUMERALS[slot - 1] ?? "I";

async function topOf(bossId: Id) {
	return await LegendDamageModel.find(
		{ bossId, damage: { $gt: 0 } },
		{ _id: 0, damage: 1, steamId: 1 }
	)
		.sort({ damage: -1 })
		.limit(LEGEND_TOP_COUNT)
		.lean<{ damage: number; steamId: string }[]>();
}

/** Today's orders of some bosses, with the ticks not folded yet. */
async function ordersOf(
	bosses: readonly BossDoc[],
	front: BossDoc | undefined,
	hunt: HuntDoc,
	now: Date
): Promise<Map<string, LegendOrder[]>> {
	const day = legendOrderDay(hunt.launchAt, now);
	const ids = bosses.map((b) => b._id);
	const [rows, ticks] = await Promise.all([
		LegendOrderModel.find(
			{ bossId: { $in: ids }, day },
			{ bossId: 1, code: 1, endsAt: 1, goal: 1, progress: 1, status: 1 }
		).lean<
			{
				bossId: Id;
				code: string;
				endsAt: Date;
				goal: number;
				progress: number;
				status: string;
			}[]
		>(),
		LegendOrderTickModel.aggregate<{
			_id: { bossId: Id; code: string };
			amount: number;
		}>([
			{ $match: { bossId: { $in: ids }, day } },
			{
				$group: {
					_id: { bossId: "$bossId", code: "$code" },
					amount: { $sum: "$amount" },
				},
			},
		]),
	]);
	const pending = new Map(
		ticks.map((t) => [`${String(t._id.bossId)}:${t._id.code}`, t.amount])
	);
	const out = new Map<string, LegendOrder[]>();
	for (const row of rows) {
		const code = LEGEND_ORDER_CODES.find((c) => c === row.code);
		if (!code) {
			continue;
		}
		const key = String(row.bossId);
		const list = out.get(key) ?? [];
		list.push({
			code,
			endsAt: row.endsAt.toISOString(),
			goal: row.goal,
			label: LEGEND_ORDER_INFO[code].label,
			progress: Math.floor(
				row.progress +
					(row.status === "open" ? (pending.get(`${key}:${code}`) ?? 0) : 0)
			),
			status: LEGEND_ORDER_STATUSES.find((st) => st === row.status) ?? "open",
		});
		out.set(key, list);
	}
	// The front legend's orders before the job made them (at the turn of a day).
	if (front && !out.has(String(front._id))) {
		const key = String(front._id);
		out.set(
			key,
			legendOrderCodes(key, day).map((code) => ({
				code,
				endsAt: legendOrderDayEnd(hunt.launchAt, day).toISOString(),
				goal: LEGEND_ORDER_INFO[code].goal,
				label: LEGEND_ORDER_INFO[code].label,
				progress: Math.floor(pending.get(`${key}:${code}`) ?? 0),
				status: "open" as const,
			}))
		);
	}
	for (const list of out.values()) {
		list.sort(
			(a, b) =>
				LEGEND_ORDER_CODES.indexOf(a.code) - LEGEND_ORDER_CODES.indexOf(b.code)
		);
	}
	return out;
}

/** The fight of each awake boss (phase, today's orders, the vote). */
async function fightsOf(
	bosses: readonly BossDoc[],
	hunt: HuntDoc,
	now: Date
): Promise<Map<string, LegendFight>> {
	const awake = bosses.filter(
		(b) => legendStatusAt(b, hunt.endsAt, now) === "awake"
	);
	const day = legendOrderDay(hunt.launchAt, now);
	const dayEnd = legendOrderDayEnd(hunt.launchAt, day);
	const [orders, votes, heals] = await Promise.all([
		// The target of the rotation's turn (#871) gets its orders first.
		ordersOf(
			awake,
			awake.find((b) => b.slot === rotationTurnAt(now).slot),
			hunt,
			now
		),
		legendVoteCounts(awake.map((b) => b._id)),
		legendHealsOf(awake.map((b) => b._id)),
	]);
	const out = new Map<string, LegendFight>();
	for (const boss of awake) {
		const key = String(boss._id);
		const phase = legendPhaseOf(boss.phase);
		const counts = votes.get(key) ?? { bounty: 0, rally: 0 };
		const closesAt = legendVoteClosesAt(boss.wakesAt);
		const today = orders.get(key) ?? [];
		out.set(key, {
			escort: legendEscortOf(boss),
			heals: heals.get(key) ?? [],
			orders: today,
			phase,
			phaseLabel: LEGEND_PHASE_INFO[phase].label,
			phaseText: LEGEND_PHASE_INFO[phase].text,
			sabotage: legendSabotageOf(boss, today, day, dayEnd),
			vote: {
				closesAt: closesAt.toISOString(),
				open: now < closesAt && legendModifierOf(boss.modifier) === null,
				options: LEGEND_MODIFIERS.map((id) => ({
					id,
					label: LEGEND_MODIFIER_INFO[id].label,
					text: LEGEND_MODIFIER_INFO[id].text,
					votes: counts[id],
				})),
				winner: legendModifierOf(boss.modifier),
			},
		});
	}
	return out;
}

/** The hunt as the update page shows it, or null without a roster. */
export async function publicHunt(
	now: Date = new Date()
): Promise<LegendsHunt | null> {
	const hunt = await latestHunt();
	if (!hunt) {
		return null;
	}
	const bosses = await bossesOf(hunt._id);
	if (bosses.length !== LEGEND_COUNT) {
		return null;
	}
	const [pending, tops, fights] = await Promise.all([
		pendingLegendDeltas(bosses.map((b) => b._id)),
		Promise.all(bosses.map((b) => topOf(b._id))),
		fightsOf(bosses, hunt, now),
	]);
	const names = await loadProfileCards(
		[
			...tops.flat().map((t) => t.steamId),
			...bosses.map((b) => b.finalBlow?.steamId),
		],
		{ by: "steamId" }
	);
	// Steam names can carry chat colour tags ("<#ef8141>Name"): every reader of
	// the hunt (site, bot, launcher) gets the name only (#921).
	const nameOf = (steamId: string) =>
		plainPlayerName(names.get(steamId)?.name) || "Player";
	const legends: Legend[] = bosses.map((boss, i) => ({
		art: boss.art,
		beatenAt: boss.beatenAt?.toISOString() ?? null,
		className: boss.className as LegendClass | null,
		fight: fights.get(String(boss._id)) ?? null,
		finalBlow: boss.finalBlow
			? {
					name: nameOf(boss.finalBlow.steamId),
					steamId: boss.finalBlow.steamId,
				}
			: null,
		health: healthOf(boss, pending.get(String(boss._id)) ?? 0),
		maxHealth: boss.maxHealth,
		name: boss.name,
		numeral: numeralOf(boss.slot),
		power: boss.powerText,
		slot: boss.slot,
		status: legendStatusAt(boss, hunt.endsAt, now),
		team: boss.team as LegendTeam,
		top: (tops[i] ?? []).map((t, rank) => ({
			damage: Math.floor(t.damage),
			name: nameOf(t.steamId),
			rank: rank + 1,
			steamId: t.steamId,
		})),
		wakesAt: boss.wakesAt.toISOString(),
		weapons: boss.weapons.map((w) => w.name),
	}));
	return {
		allBeaten: legends.every((l) => l.status === "beaten"),
		endsAt: hunt.endsAt.toISOString(),
		legends,
		open: true,
		rotation: legendRotationAt(now),
		season: hunt.season,
	};
}

/** Rank of `damage` on a boss's board (1 = most). */
async function rankOf(bossId: Id, damage: number): Promise<number> {
	return (
		(await LegendDamageModel.countDocuments({
			bossId,
			damage: { $gt: damage },
		})) + 1
	);
}

/** The viewer's damage, final blows and banners. */
export async function viewerLegends(viewer: {
	steamId: string;
	userId: Id;
}): Promise<LegendsMe> {
	const hunt = await latestHunt();
	const bosses = hunt ? await bossesOf(hunt._id) : [];
	const [rows, owned, votes] = await Promise.all([
		LegendDamageModel.find(
			{ bossId: { $in: bosses.map((b) => b._id) }, userId: viewer.userId },
			{ bossId: 1, damage: 1 }
		).lean<{ bossId: Id; damage: number }[]>(),
		FlairUnlockModel.find(
			{
				itemId: {
					$in: [
						...bosses.map((b) => legendBannerId(b.slot)),
						LEGEND_CREST_BANNER_ID,
					],
				},
				steamId: viewer.steamId,
			},
			{ itemId: 1 }
		).lean<{ itemId: string }[]>(),
		LegendVoteModel.find(
			{ bossId: { $in: bosses.map((b) => b._id) }, userId: viewer.userId },
			{ bossId: 1, choice: 1 }
		).lean<{ bossId: Id; choice: string }[]>(),
	]);
	const damageOf = new Map(rows.map((r) => [String(r.bossId), r.damage]));
	const voteOf = new Map(
		votes.map((v) => [String(v.bossId), legendModifierOf(v.choice)])
	);
	const ownedIds = new Set(owned.map((o) => o.itemId));
	const legends = await Promise.all(
		bosses.map(async (boss) => {
			const damage = Math.floor(damageOf.get(String(boss._id)) ?? 0);
			return {
				bannerEarned: ownedIds.has(legendBannerId(boss.slot)),
				damage,
				finalBlow: boss.finalBlow?.steamId === viewer.steamId,
				rank: damage > 0 ? await rankOf(boss._id, damage) : null,
				slot: boss.slot,
				tier: legendTierOf(damage)?.id ?? null,
				vote: voteOf.get(String(boss._id)) ?? null,
			};
		})
	);
	return {
		isLegend: bosses.some((b) => b.steamId === viewer.steamId),
		legends,
		slayer: ownedIds.has(LEGEND_CREST_BANNER_ID),
	};
}

/** Everything about the roster, for the root admin page. */
export async function adminLegends(
	now: Date = new Date()
): Promise<LegendsAdmin> {
	const hunt: HuntDoc | null = await latestHunt();
	const [flagOn, bosses, view] = await Promise.all([
		isFlagEnabled("legendsHunt"),
		hunt ? bossesOf(hunt._id) : Promise.resolve([]),
		publicHunt(now),
	]);
	const cards = new Map((view?.legends ?? []).map((l) => [l.slot, l]));
	return {
		endsAt: hunt?.endsAt.toISOString() ?? null,
		flagOn,
		launchAt: hunt?.launchAt.toISOString() ?? null,
		legends: bosses.flatMap((boss) => {
			const card = cards.get(boss.slot);
			return card
				? [
						{
							...card,
							cosmetics: boss.cosmetics,
							powerKey: boss.power as LegendPower,
							robotHealth: boss.robotHealth,
							steamId: boss.steamId,
							weaponItems: boss.weapons,
						},
					]
				: [];
		}),
		season: hunt?.season ?? null,
	};
}

/** News the plugin gets: the last 30 minutes, at most 20 lines. */
const GAME_NEWS_MS = 30 * 60_000;
const GAME_NEWS_MAX = 20;

/** The legends awake now, for the game plugin (none while the flag is off). */
export async function gameLegends(
	now: Date = new Date()
): Promise<LegendsGameResponse> {
	const out: LegendsGameResponse = {
		legends: [],
		news: [],
		now: Math.floor(now.getTime() / 1000),
	};
	if (!(await isFlagEnabled("legendsHunt"))) {
		return out;
	}
	const hunt = await latestHunt();
	if (!hunt) {
		return out;
	}
	const bosses = await bossesOf(hunt._id);
	const awake = bosses.filter(
		(b) => legendStatusAt(b, hunt.endsAt, now) === "awake"
	);
	const [pending, news, heals] = await Promise.all([
		pendingLegendDeltas(awake.map((b) => b._id)),
		LegendNewsModel.find(
			{ at: { $gte: new Date(now.getTime() - GAME_NEWS_MS) } },
			{ at: 1, key: 1, text: 1 }
		)
			.sort({ at: 1 })
			.limit(GAME_NEWS_MAX)
			.lean<{ at: Date; key: string; text: string }[]>(),
		gameLegendHeals(now),
	]);
	out.heals = heals;
	out.news = news.map((n) => ({
		at: Math.floor(n.at.getTime() / 1000),
		id: n.key,
		text: n.text,
	}));
	out.target = gameTarget(bosses, hunt.endsAt, now);
	out.legends = awake.map((boss) => ({
		className: boss.className,
		cosmetics: boss.cosmetics,
		escort: gameEscortOf(boss),
		health: healthOf(boss, pending.get(String(boss._id)) ?? 0),
		id: String(boss._id),
		maxHealth: boss.maxHealth,
		modifier: legendModifierOf(boss.modifier),
		name: boss.name,
		numeral: numeralOf(boss.slot),
		phase: legendPhaseOf(boss.phase),
		phaseLabel: LEGEND_PHASE_INFO[legendPhaseOf(boss.phase)].label,
		power: boss.power,
		robotHealth: boss.robotHealth,
		slot: boss.slot,
		team: boss.team,
		weapons: boss.weapons,
	}));
	return out;
}

// Defeat the 7 Legends on the game servers (titan-legends):
// - `legend:<legendId>` counters: a player's damage on an awake legend. The
//   player's own damage is `$inc`ed in the event transaction; the shared pool
//   is not (one document every server hits): a `LegendDelta` row is inserted
//   and folded after commit (services/legends/fold.ts), like the community
//   week. Per-hit and per-minute caps: the plugin and the counter prefix cap.
// - `legend.wave.lost`: the legend heals 2% of its pool (a negative delta).
// - `legend.killed`: the robot's health left at the kill comes off the pool,
//   credited to the killer.
// - `legend:do:<code>` counters: everything else a player does on any server
//   (a Titan Law code: kills, captures, healing, the weak points) hits the
//   target of the rotation's turn (#871), at the rate of the shared table
//   (@hype/contracts/legends-damage); a finished contract does too
//   (`dealFrontLegendDamage`, from the contracts handler). The community boss
//   fight of the update page.
// - `legend:do:<legendId>:<code>`: the same, done around that legend (#1791):
//   it hits that legend while it is awake, else the target.
// Everything for a legend that is not awake at the time of the event is
// ignored.
//
// The community fight (#775, @hype/contracts/legends-fight): play counts by
// the legend's phase and the vote's modifier, a robot kill takes a chunk of
// the bar, and what today's orders ask for is ticked (`LegendOrderTick`,
// folded by the `legends-fold` job).
//
// Each pool delta carries its kind, Law code, raw amount and source (server,
// map, mode; class, weapon and team when the plugin says) for the
// contribution ledger the fold writes (#870, services/legends/ledger.ts).
// The plugin says them as three more key parts, `legend:<legendId>:<class>:
// <defindex>:<team>` and `legend:do:[<legendId>:]<code>:<class>:<defindex>:
// <team>`, and as the `killer*` fields of `legend.killed` (#1118); hits are grouped by
// that detail, one delta per group (legends-source.ts reads it).
import {
	LEGEND_HEAL_SHARE,
	LEGEND_WEAK_POINT_BASE,
	legendDamageRule,
	legendKillChunk,
	legendPlayDamage,
	legendWaveHeal,
} from "@hype/contracts/legends-hunt";
import { legendLedgerKindOf } from "@hype/contracts/legends-ledger";
import { ProfileModel } from "@hype/db";
import { legendPlayParts } from "@hype/game-contract";

import type {
	CounterEntryInput,
	CounterWindow,
	EventCtx,
} from "../core/registry";
import type { ObjectId } from "../core/types";
import {
	type AwakeBoss,
	addPlayerDamage,
	addPoolDelta,
	awakeBoss,
	frontBoss,
	type PoolPart,
	tickOrders,
} from "./legends-pool";
import {
	type LegendPlayerDetail,
	legendDetailKey,
	legendDetailOfKill,
	legendDetailOfParts,
	splitByWeight,
} from "./legends-source";

/** A Law code the game may report as `legend:do:<code>` (not the robot hit). */
export function isLegendPlayCode(code: string): boolean {
	const rule = legendDamageRule(code);
	if (rule) {
		return rule.origin === "game" && code !== "boss_damage";
	}
	return Object.hasOwn(LEGEND_WEAK_POINT_BASE, code);
}

/** Play codes with one detail (the class, weapon and team of their keys). */
interface PlayGroup {
	amounts: Map<string, number>;
	detail: LegendPlayerDetail;
}

/**
 * Hit a legend with plays of the event's player; returns the damage dealt. A
 * code's damage is of its whole amount (as with no detail), then shared out
 * over the groups by their amounts, one pool delta per group.
 */
async function hitWithPlay(
	ctx: EventCtx,
	boss: AwakeBoss | null,
	groups: readonly PlayGroup[]
): Promise<number> {
	if (!(boss && ctx.steamId && ctx.userId)) {
		return 0;
	}
	const amounts = new Map<string, number>();
	for (const group of groups) {
		for (const [code, amount] of group.amounts) {
			amounts.set(code, (amounts.get(code) ?? 0) + amount);
		}
	}
	let damage = 0;
	const parts: PoolPart[][] = groups.map(() => []);
	for (const [code, amount] of amounts) {
		const dealt = legendPlayDamage(code, amount, boss.className, boss.fight);
		if (dealt <= 0) {
			continue;
		}
		damage += dealt;
		const units = groups.map((g) => g.amounts.get(code) ?? 0);
		splitByWeight(dealt, units).forEach((delta, i) => {
			if (delta > 0) {
				parts[i]?.push({
					code,
					delta,
					kind: legendLedgerKindOf(code),
					units: units[i] ?? 0,
				});
			}
		});
	}
	await tickOrders(ctx, boss, amounts);
	if (damage <= 0) {
		return 0;
	}
	const player = { steamId: ctx.steamId, userId: ctx.userId };
	await addPlayerDamage(ctx, boss._id, player, damage);
	for (const [i, group] of groups.entries()) {
		const own = parts[i] ?? [];
		if (own.length > 0) {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction, a few details per batch
			await addPoolDelta(ctx, boss._id, player, own, group.detail);
		}
	}
	return damage;
}

/**
 * Damage on the front legend for `amount` of a table code by the event's
 * player (a finished contract is `finish_contract`, 1). 0 while no legend is
 * awake.
 */
export async function dealFrontLegendDamage(
	ctx: EventCtx,
	code: string,
	amount: number
): Promise<number> {
	return await hitWithPlay(ctx, await frontBoss(ctx), [
		{ amounts: new Map([[code, amount]]), detail: {} },
	]);
}

/** Robot damage on one legend with one detail. */
interface HitGroup {
	boss: AwakeBoss;
	damage: number;
	detail: LegendPlayerDetail;
}

/** Add a counter entry's play code to its detail's group. */
function addPlay(
	play: Map<string, PlayGroup>,
	code: string,
	delta: number,
	detail: LegendPlayerDetail
): void {
	const key = legendDetailKey(detail);
	const group = play.get(key) ?? { amounts: new Map(), detail };
	group.amounts.set(code, (group.amounts.get(code) ?? 0) + Math.max(0, delta));
	play.set(key, group);
}

/** The plays that hit one legend, by detail. */
interface PlayTarget {
	boss: AwakeBoss | null;
	groups: Map<string, PlayGroup>;
}

/**
 * Sort the `legend:do:` entries by the legend they hit: the one the key names
 * while it is awake, else the target. Returns the keys that are no play.
 */
async function applyPlays(
	ctx: EventCtx,
	entries: readonly CounterEntryInput[],
	awakeById: (legendId: string) => Promise<AwakeBoss | null>
): Promise<string[]> {
	const ignored: string[] = [];
	const targets = new Map<string, PlayTarget>();
	for (const entry of entries) {
		const { legendId, rest } = legendPlayParts(entry.parts);
		const code = rest[0] ?? "";
		if (rest.length > 4 || !isLegendPlayCode(code)) {
			ignored.push(entry.key);
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: read once per legend, one or two per batch
		const boss = legendId ? await awakeById(legendId) : null;
		const key = boss ? String(boss._id) : "";
		const target = targets.get(key) ?? { boss, groups: new Map() };
		addPlay(
			target.groups,
			code,
			entry.delta,
			legendDetailOfParts(rest.slice(1))
		);
		targets.set(key, target);
	}
	for (const { boss, groups } of targets.values()) {
		// biome-ignore lint/performance/noAwaitInLoops: writes share one game context, one after another
		await hitWithPlay(ctx, boss ?? (await frontBoss(ctx)), [
			...groups.values(),
		]);
	}
	return ignored;
}

/**
 * `legend:<legendId>` and `legend:do:[<legendId>:]<code>` handler, each with
 * or without the detail parts `:<class>:<defindex>:<team>`.
 */
export async function applyLegendCounters(
	ctx: EventCtx,
	entries: CounterEntryInput[],
	_window: CounterWindow
): Promise<{ ignored: string[] }> {
	const all = entries.map((e) => e.key);
	if (!(ctx.steamId && ctx.userId)) {
		return { ignored: all };
	}
	const player = { steamId: ctx.steamId, userId: ctx.userId };
	const ignored: string[] = [];
	const plays: CounterEntryInput[] = [];
	const bosses = new Map<string, AwakeBoss | null>();
	const awakeById = async (legendId: string): Promise<AwakeBoss | null> => {
		const known = bosses.get(legendId);
		if (known !== undefined) {
			return known;
		}
		const boss = await awakeBoss(ctx, legendId);
		bosses.set(legendId, boss);
		return boss;
	};
	const hits = new Map<string, HitGroup>();
	for (const entry of entries) {
		if (entry.parts[0] === "do") {
			plays.push(entry);
			continue;
		}
		const bossId = entry.parts.length <= 4 ? (entry.parts[0] ?? "") : "";
		// biome-ignore lint/performance/noAwaitInLoops: one legend awake per batch in practice
		const boss = await awakeById(bossId);
		if (!boss) {
			ignored.push(entry.key);
			continue;
		}
		const damage = Math.floor(entry.delta);
		if (damage <= 0) {
			continue;
		}
		const detail = legendDetailOfParts(entry.parts.slice(1));
		const key = `${bossId}|${legendDetailKey(detail)}`;
		const group = hits.get(key) ?? { boss, damage: 0, detail };
		group.damage += damage;
		hits.set(key, group);
	}
	for (const { boss, damage, detail } of hits.values()) {
		// biome-ignore lint/performance/noAwaitInLoops: writes share one game context, one after another
		await addPlayerDamage(ctx, boss._id, player, damage);
		await addPoolDelta(
			ctx,
			boss._id,
			player,
			[{ code: "boss_damage", delta: damage, kind: "damage", units: damage }],
			detail
		);
	}
	ignored.push(...(await applyPlays(ctx, plays, awakeById)));
	return { ignored };
}

/** `legend.wave.lost`: the legend heals 2% of its pool (4% in its last stand). */
export async function applyLegendWaveLost(
	ctx: EventCtx,
	p: { legendId: string }
): Promise<{ healed: number }> {
	const boss = await awakeBoss(ctx, p.legendId);
	if (!boss) {
		return { healed: 0 };
	}
	const healed = legendWaveHeal(
		boss.maxHealth,
		LEGEND_HEAL_SHARE,
		boss.fight.phase
	);
	await addPoolDelta(ctx, boss._id, null, [
		{ code: "wave_lost", delta: -healed, kind: "heal", units: 1 },
	]);
	ctx.audit({ legendId: p.legendId });
	return { healed };
}

/**
 * `legend.killed`: the robot's health left comes off the pool, and the kill
 * chunk (0.2% of the bar, by phase and modifier), credited to the killer; it
 * ticks the robot order.
 */
export async function applyLegendKilled(
	ctx: EventCtx,
	p: {
		killer: string | null;
		killerClass?: string | null;
		killerTeam?: string | null;
		killerWeapon?: number | null;
		legendId: string;
		remaining: number;
	}
): Promise<{ credited: number }> {
	const boss = await awakeBoss(ctx, p.legendId);
	if (!boss) {
		return { credited: 0 };
	}
	await tickOrders(ctx, boss, new Map([["robot", 1]]));
	const credited =
		Math.max(0, Math.min(p.remaining, boss.robotHealth)) +
		legendKillChunk(boss.maxHealth, boss.fight);
	if (credited === 0) {
		return { credited };
	}
	const profile = p.killer
		? await ProfileModel.findOne(
				{ steamId: p.killer },
				{ steamId: 1, userId: 1 },
				{ session: ctx.session }
			).lean<{ steamId: string; userId?: ObjectId }>()
		: null;
	const killer =
		profile?.userId && p.killer
			? { steamId: p.killer, userId: profile.userId }
			: null;
	if (killer) {
		await addPlayerDamage(ctx, boss._id, killer, credited);
	}
	await addPoolDelta(
		ctx,
		boss._id,
		killer,
		[{ code: null, delta: credited, kind: "legendKill", units: 1 }],
		legendDetailOfKill(p)
	);
	ctx.audit({ killer: p.killer, legendId: p.legendId });
	return { credited };
}

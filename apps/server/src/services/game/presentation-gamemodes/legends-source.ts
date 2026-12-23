// Where a legend contribution happened, for the ledger (#870): the game
// server of the event, the map it runs (its install's heartbeat) and the
// game mode from the map's prefix. Class, weapon and team come from the
// plugin when it sends them (null otherwise): the last three parts of a
// counter key (`legend:<legendId>:<class>:<defindex>:<team>`,
// `legend:do:[<legendId>:]<code>:<class>:<defindex>:<team>`) or the `killer*` fields of
// `legend.killed` (#1118). A website action (a finished contract) has no
// server or map.
import { legendModeOfMap } from "@hype/contracts/legends-ledger";
import { GameInstallModel } from "@hype/db";
import {
	LEGEND_DEFINDEX_MAX,
	LEGEND_PLAYER_CLASSES,
	LEGEND_PLAYER_TEAMS,
} from "@hype/game-contract";

import type { EventCtx } from "../core/registry";
import type { ObjectId } from "../core/types";

export interface LegendSource {
	className: string | null;
	map: string | null;
	mode: string | null;
	serverId: ObjectId | null;
	team: string | null;
	weapon: string | null;
}

/** What the plugin may say about the player (all optional). */
export interface LegendPlayerDetail {
	className?: string | null;
	team?: string | null;
	weapon?: string | null;
}

/** An item definition index as a key part (digits only, at most LEGEND_DEFINDEX_MAX). */
const DEFINDEX_RE = /^\d{1,7}$/;

const defindexOf = (part: string | undefined): string | null => {
	if (part === undefined || !DEFINDEX_RE.test(part)) {
		return null;
	}
	const n = Number(part);
	return n <= LEGEND_DEFINDEX_MAX ? String(n) : null;
};

const partOf = <T extends string>(
	list: readonly T[],
	part: string | undefined
): T | null => list.find((v) => v === part?.toLowerCase()) ?? null;

/**
 * The detail of a counter key's last parts, `<class>:<defindex>:<team>`
 * (pure). A missing part or one that does not read is null; the hit counts
 * either way.
 */
export function legendDetailOfParts(
	parts: readonly string[]
): Required<LegendPlayerDetail> {
	const [className, defindex, team] = parts;
	return {
		className: partOf(LEGEND_PLAYER_CLASSES, className),
		team: partOf(LEGEND_PLAYER_TEAMS, team),
		weapon: defindexOf(defindex),
	};
}

/** The detail `legend.killed` gives about the killer (pure). */
export function legendDetailOfKill(p: {
	killerClass?: string | null;
	killerTeam?: string | null;
	killerWeapon?: number | null;
}): Required<LegendPlayerDetail> {
	return legendDetailOfParts([
		p.killerClass ?? "",
		typeof p.killerWeapon === "number" ? String(p.killerWeapon) : "",
		p.killerTeam ?? "",
	]);
}

/** One key per distinct detail, to group hits by it (pure). */
export const legendDetailKey = (d: LegendPlayerDetail): string =>
	[d.className ?? "", d.weapon ?? "", d.team ?? ""].join("|");

/**
 * `total` split over `weights` in proportion (pure), the largest remainders
 * rounded up, so the parts are whole and add up to `total`. All to the first
 * when no weight is positive.
 */
export function splitByWeight(
	total: number,
	weights: readonly number[]
): number[] {
	const sum = weights.reduce((s, w) => s + Math.max(0, w), 0);
	if (sum <= 0) {
		return weights.map((_, i) => (i === 0 ? total : 0));
	}
	const exact = weights.map((w) => (total * Math.max(0, w)) / sum);
	const out = exact.map(Math.floor);
	let left = total - out.reduce((s, v) => s + v, 0);
	const order = exact
		.map((v, i) => ({ i, rest: v - Math.floor(v) }))
		.sort((a, b) => b.rest - a.rest || a.i - b.i);
	for (const { i } of order) {
		if (left <= 0) {
			break;
		}
		out[i] = (out[i] ?? 0) + 1;
		left -= 1;
	}
	return out;
}

const maps = new WeakMap<EventCtx, Promise<string | null>>();

/** The map the event's server runs (read once per event), or null. */
function mapOf(ctx: EventCtx): Promise<string | null> {
	let map = maps.get(ctx);
	if (!map) {
		map = GameInstallModel.findOne(
			{ installId: ctx.install.installId },
			{ map: 1 },
			{ session: ctx.session }
		)
			.lean<{ map?: string }>()
			.then((doc) => doc?.map || null);
		maps.set(ctx, map);
	}
	return map;
}

const clean = (v: string | null | undefined): string | null =>
	typeof v === "string" && v.trim() !== "" ? v.trim().toLowerCase() : null;

/** The ledger source of a game event (server, map, mode and what the plugin said). */
export async function legendSourceOf(
	ctx: EventCtx,
	detail: LegendPlayerDetail = {}
): Promise<LegendSource> {
	const game = ctx.origin !== "site";
	const map = game ? await mapOf(ctx) : null;
	return {
		className: clean(detail.className),
		map,
		mode: legendModeOfMap(map),
		serverId: game ? ctx.server._id : null,
		team: clean(detail.team),
		weapon: clean(detail.weapon),
	};
}

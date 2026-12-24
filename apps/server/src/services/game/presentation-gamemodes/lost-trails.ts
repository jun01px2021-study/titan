// The stored lost trails of a player (`GameCosmetics.lostTrails`): the
// allow-lists, the per-point last-write-wins write and the section body. Used
// by `plus.set` / `plus.lostTrails.copy` (./plus.ts) and by the presets
// (./lost-presets.ts).
import { GameCosmeticsModel } from "@hype/db";
import {
	COSMETIC_RANDOM,
	LOST_TRAIL_PARTICLES,
	LOST_TRAIL_POINTS,
	LOST_TRAIL_SPECIAL,
	type LostTrailPoint,
	type PlusSection,
} from "@hype/game-contract";

import type { EventCtx } from "../core/registry";
import { cosmeticsDoc, isNewest, type Player, stampOf } from "./common";

const PARTICLES = new Set<string>(LOST_TRAIL_PARTICLES);
const SPECIAL = new Set<string>(LOST_TRAIL_SPECIAL);

export function checkLostTrail(ctx: EventCtx, point: string, value: string) {
	if (value === "" || value === COSMETIC_RANDOM) {
		return;
	}
	const allowed = point === "special" ? SPECIAL : PARTICLES;
	if (!allowed.has(value)) {
		ctx.reject("INVALID_VALUE", `Unknown lost trail ${value}`);
	}
}

/** Write the values of `points`; a point with a newer stored write is ignored. */
export async function setLostTrails(
	ctx: EventCtx,
	player: Player,
	points: readonly LostTrailPoint[],
	values: Partial<Record<LostTrailPoint, string>>
): Promise<{ applied: string[]; ignored: string[] }> {
	const doc = await cosmeticsDoc(ctx, player);
	const applied: string[] = [];
	const ignored: string[] = [];
	const $set: Record<string, unknown> = {};
	for (const point of points) {
		const key = `lostTrails.${point}`;
		if (!isNewest(ctx, stampOf(doc.updatedAt, key))) {
			ignored.push(key);
			continue;
		}
		$set[key] = values[point] ?? "";
		$set[`updatedAt.${key}`] = ctx.occurredAt;
		applied.push(key);
	}
	if (applied.length > 0) {
		await GameCosmeticsModel.updateOne(
			{ steamId: player.steamId },
			{ $set },
			{ session: ctx.session }
		);
		ctx.touch(player.steamId, "plus");
	}
	return { applied, ignored };
}

/** Stored value → allow-listed value ("" for anything unknown). */
export function sanitizeTrail(point: LostTrailPoint, v: unknown): string {
	if (typeof v !== "string" || v === "") {
		return "";
	}
	if (v === COSMETIC_RANDOM) {
		return v;
	}
	return (point === "special" ? SPECIAL : PARTICLES).has(v) ? v : "";
}

/** The value of every point, for the snapshot section. */
export function lostTrailsBody(
	stored: Partial<Record<LostTrailPoint, unknown>> | null | undefined
): PlusSection["lostTrails"] {
	return Object.fromEntries(
		LOST_TRAIL_POINTS.map((pt) => [pt, sanitizeTrail(pt, stored?.[pt])])
	) as PlusSection["lostTrails"];
}

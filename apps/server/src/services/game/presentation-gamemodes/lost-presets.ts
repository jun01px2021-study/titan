// Lost trail presets (titantf/titan#374), `plus.set {field: "lostPreset"}`: a
// player saves the stored lost trails under a name and loads or deletes them
// again, free for everyone. The event carries only the name: what is saved are
// the trails the server has, and loading them asks `lostTrailNeedsPlus` for
// every point again, so a preset never gives an effect of Titan+ (#1817).
import { GameCosmeticsModel } from "@hype/db";
import {
	cleanLostPresetName,
	LOST_PRESETS_MAX,
	LOST_TRAIL_POINTS,
	type LostTrailPoint,
	lostTrailNeedsPlus,
	type PlusSection,
	type PlusSetPayload,
	sameLostPreset,
} from "@hype/game-contract";

import type { EventCtx } from "../core/registry";
import {
	cosmeticsDoc,
	isNewest,
	type Player,
	plusActive,
	requirePlus,
} from "./common";
import { lostTrailsBody, setLostTrails } from "./lost-trails";

type LostPresetPayload = Extract<PlusSetPayload, { field: "lostPreset" }>;

interface StoredPreset {
	name: string;
	savedAt: Date;
	trails?: Partial<Record<LostTrailPoint, unknown>> | null;
}

interface Applied {
	applied: string[];
	ignored: string[];
}

const KEY = "lostPresets";

async function writePresets(
	ctx: EventCtx,
	player: Player,
	lostPresets: readonly StoredPreset[]
): Promise<Applied> {
	const $set: Record<string, unknown> = { lostPresets };
	await GameCosmeticsModel.updateOne(
		{ steamId: player.steamId },
		{ $set },
		{ session: ctx.session }
	);
	ctx.touch(player.steamId, "plus");
	return { applied: [KEY], ignored: [] };
}

/**
 * Wear a preset: every point gets the preset's value, also "off". Without
 * Titan+ the points with an effect that needs it keep what the player has, as
 * in `plus.lostTrails.copy`.
 */
async function loadPreset(
	ctx: EventCtx,
	player: Player,
	preset: StoredPreset
): Promise<Applied> {
	const trails = lostTrailsBody(preset.trails);
	const plus = await plusActive(ctx, player.userId, ctx.occurredAt);
	const points = LOST_TRAIL_POINTS.filter(
		(pt) => plus || !lostTrailNeedsPlus(pt, trails[pt])
	);
	if (
		points.length < LOST_TRAIL_POINTS.length &&
		points.every((pt) => trails[pt] === "")
	) {
		await requirePlus(ctx, player);
	}
	return await setLostTrails(ctx, player, points, trails);
}

export async function applyLostPreset(
	ctx: EventCtx,
	player: Player,
	{ action, name }: LostPresetPayload
): Promise<Applied> {
	const doc = await cosmeticsDoc(ctx, player);
	const presets = (doc.lostPresets ?? []) as unknown as StoredPreset[];
	const held = presets.find((preset) => sameLostPreset(preset.name, name));
	if (action !== "save") {
		if (!held) {
			return ctx.reject("PRESET_NOT_FOUND", "No preset with this name");
		}
		if (action === "load") {
			return await loadPreset(ctx, player, held);
		}
	}
	// A late event (the server was offline) does not undo a newer save.
	if (held && !isNewest(ctx, held.savedAt)) {
		return { applied: [], ignored: [KEY] };
	}
	if (action === "delete") {
		return await writePresets(
			ctx,
			player,
			presets.filter((preset) => preset !== held)
		);
	}
	const trails = lostTrailsBody(doc.lostTrails);
	if (LOST_TRAIL_POINTS.every((pt) => trails[pt] === "")) {
		return ctx.reject("PRESET_EMPTY", "No lost trail to save");
	}
	if (!held && presets.length >= LOST_PRESETS_MAX) {
		return ctx.reject("PRESETS_FULL", `At most ${LOST_PRESETS_MAX} presets`);
	}
	const saved: StoredPreset = { name, savedAt: ctx.occurredAt, trails };
	return await writePresets(
		ctx,
		player,
		held
			? presets.map((preset) => (preset === held ? saved : preset))
			: [...presets, saved]
	);
}

/** The presets of the `plus` section, in the order they were first saved. */
export function lostPresetsBody(stored: unknown): PlusSection["lostPresets"] {
	const presets = Array.isArray(stored) ? (stored as StoredPreset[]) : [];
	return presets.slice(0, LOST_PRESETS_MAX).map((preset) => ({
		name: cleanLostPresetName(String(preset.name ?? "")),
		trails: lostTrailsBody(preset.trails),
	}));
}

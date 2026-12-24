// What PLAY says while outdated packs are updated before TF2 starts (#1442,
// src-tauri/src/content/before_play.rs).
import type { UpdatingPack } from "./game-run";
import { percentOf } from "./pack-look";
import { isActivePhase, useContentProgress } from "./queries";
import type { ProgressEvent } from "./types";

/** "45% · Titan Core": the pack being updated and how far it is. */
export function updateLine(
	updating: readonly UpdatingPack[],
	progress: Readonly<Record<string, ProgressEvent>>
): string {
	const now =
		updating.find(({ key }) => isActivePhase(progress[key]?.phase)) ??
		updating[0];
	if (!now) {
		return "";
	}
	const event = progress[now.key];
	const percent = isActivePhase(event?.phase) ? percentOf(event) : null;
	return percent === null ? now.name : `${percent}% · ${now.name}`;
}

/** "Updating Titan Core and 2 more, then TF2 starts". */
export function updateTip(updating: readonly UpdatingPack[]): string {
	const more = updating.length > 1 ? ` and ${updating.length - 1} more` : "";
	return `Updating ${updating[0]?.name ?? "packs"}${more}, then TF2 starts`;
}

export const useUpdateLine = (updating: readonly UpdatingPack[]) =>
	updateLine(updating, useContentProgress());

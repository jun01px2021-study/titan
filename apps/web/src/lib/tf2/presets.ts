// Shared presets on titan.tf's API (#2031): what every class of a preset wore
// when its player pressed Share. A copy, so what they wear later does not
// change it.

import {
	presetContract,
	type SharedPreset,
	TF2_CREATIONS_API_PATH,
} from "@hype/contracts/tf2-creations/index";

import { api } from "@/lib/api-client";

export const PRESETS_API_PATH = `${TF2_CREATIONS_API_PATH}/${presetContract.path}`;

/** The presets the signed-in player shared, last one first. */
export function mySharedPresets(
	cursor?: string
): Promise<SharedPreset["Page"]> {
	return api.get<SharedPreset["Page"]>(`${PRESETS_API_PATH}/mine`, { cursor });
}

export function createSharedPreset(
	input: SharedPreset["CreateInput"]
): Promise<SharedPreset["Detail"]> {
	return api.post<SharedPreset["Detail"]>(PRESETS_API_PATH, input);
}

/** Its link stops opening. */
export async function deleteSharedPreset(slug: string): Promise<void> {
	await api.delete<undefined>(
		`${PRESETS_API_PATH}/${encodeURIComponent(slug)}`
	);
}

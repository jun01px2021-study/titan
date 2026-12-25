// Saved TF2 loadouts on titan.tf's API (`/api/tf2/creations/loadouts`, the
// routes in apps/server/src/routes/tf2-creations/routes.ts). Every loadout
// screen reads and writes through these calls and nothing else; the bodies
// and answers are the shared contract's, so the server checks them again.

import type {
	WeaponCounts,
	WornItems,
} from "@hype/contracts/tf2-creations/active";
import {
	type ActiveLoadouts,
	type BrowseSort,
	type Loadout,
	loadoutContract,
	type PresetLoadouts,
	type SaveState,
	TF2_CREATIONS_API_PATH,
	type TfClass,
} from "@hype/contracts/tf2-creations/index";
import type {
	PresetChange,
	SavedPresets,
} from "@hype/contracts/tf2-creations/preset-changes";
import type { Wear } from "@hype/contracts/tf2-creations/wear";

import { api } from "@/lib/api-client";

export const LOADOUTS_API_PATH = `${TF2_CREATIONS_API_PATH}/${loadoutContract.path}`;

const one = (slug: string) =>
	`${LOADOUTS_API_PATH}/${encodeURIComponent(slug)}`;

export interface BrowseLoadoutsQuery {
	class?: TfClass;
	cursor?: string;
	sort?: BrowseSort;
}

/** Public loadouts, newest or most saved first, one class or all. */
export function browseLoadouts(
	query: BrowseLoadoutsQuery
): Promise<Loadout["Page"]> {
	return api.get<Loadout["Page"]>(LOADOUTS_API_PATH, {
		class: query.class,
		cursor: query.cursor,
		sort: query.sort,
	});
}

type ListQuery = Pick<BrowseLoadoutsQuery, "class" | "cursor">;

/** The signed-in player's own loadouts, last edited first, one class or all. */
export function myLoadouts({
	class: cls,
	cursor,
}: ListQuery): Promise<Loadout["Page"]> {
	return api.get<Loadout["Page"]>(`${LOADOUTS_API_PATH}/mine`, {
		class: cls,
		cursor,
	});
}

/** Other players' loadouts the signed-in player saved, last saved first. */
export function savedLoadouts({
	class: cls,
	cursor,
}: ListQuery): Promise<Loadout["Page"]> {
	return api.get<Loadout["Page"]>(`${LOADOUTS_API_PATH}/saved`, {
		class: cls,
		cursor,
	});
}

/** How many players wear each TF2 item in a loadout, most worn first. */
export function wornItems(): Promise<WornItems> {
	return api.get<WornItems>(`${LOADOUTS_API_PATH}/worn`);
}

/** What the signed-in player's Strange loadout weapons counted so far. */
export function weaponCounts(): Promise<WeaponCounts> {
	return api.get<WeaponCounts>(`${LOADOUTS_API_PATH}/active/counts`);
}

/** One loadout by its share slug; a private one answers 404 to others. */
export function getLoadout(slug: string): Promise<Loadout["Detail"]> {
	return api.get<Loadout["Detail"]>(one(slug));
}

export function createLoadout(
	input: Loadout["CreateInput"]
): Promise<Loadout["Detail"]> {
	return api.post<Loadout["Detail"]>(LOADOUTS_API_PATH, input);
}

export function updateLoadout(
	slug: string,
	input: Loadout["UpdateInput"]
): Promise<Loadout["Detail"]> {
	return api.patch<Loadout["Detail"]>(one(slug), input);
}

export async function deleteLoadout(slug: string): Promise<void> {
	await api.delete<undefined>(one(slug));
}

/** Adds someone else's loadout to my saved list, or takes it off. */
export function setLoadoutSaved(
	slug: string,
	saved: boolean
): Promise<SaveState> {
	const path = `${one(slug)}/save`;
	return saved ? api.put<SaveState>(path) : api.delete<SaveState>(path);
}

const ACTIVE_PATH = `${LOADOUTS_API_PATH}/active`;

/** The loadouts I wear on Titan's servers, one a class at most. */
export function activeLoadouts(): Promise<ActiveLoadouts> {
	return api.get<ActiveLoadouts>(ACTIVE_PATH);
}

/** Wears one of my own loadouts; it takes the place of its class's last one. */
export function wearLoadout(slug: string): Promise<ActiveLoadouts> {
	return api.put<ActiveLoadouts>(ACTIVE_PATH, { slug });
}

/** Back to my own Steam items on this class. */
export function stopWearing(cls: TfClass): Promise<ActiveLoadouts> {
	return api.delete<ActiveLoadouts>(`${ACTIVE_PATH}/${cls}`);
}

const presetPath = (preset: number) => `${ACTIVE_PATH}/presets/${preset}`;

/** What I wear on each class in one of my loadout presets, with its items. */
export function presetLoadouts(preset: number): Promise<PresetLoadouts> {
	return api.get<PresetLoadouts>(presetPath(preset));
}

/** Saves one class's items in a preset: worn from the next spawn there. */
export function savePresetLoadout({
	payload,
	preset,
}: {
	payload: Loadout["Payload"];
	preset: number;
}): Promise<PresetLoadouts> {
	return api.put<PresetLoadouts>(presetPath(preset), payload);
}

/** Saves many classes and presets together, or none of them. */
export function savePresetLoadouts(
	changes: readonly PresetChange[]
): Promise<SavedPresets> {
	return api.put<SavedPresets>(`${ACTIVE_PATH}/presets`, { changes });
}

/** Puts whole loadouts on classes of a preset, all of them or none. What a
 * class wore and nobody saved goes into my list. */
export function wearOnPreset(
	preset: number,
	wears: readonly Wear[]
): Promise<PresetLoadouts> {
	return api.put<PresetLoadouts>(`${presetPath(preset)}/wear`, { wears });
}

/** Copies a loadout I can read into my own list. */
export function forkLoadout(
	slug: string,
	input: Loadout["ForkInput"]
): Promise<Loadout["Detail"]> {
	return api.post<Loadout["Detail"]>(`${one(slug)}/fork`, input);
}

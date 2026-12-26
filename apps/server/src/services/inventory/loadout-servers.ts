// The loadout preset a player tied to a game server (#169). It is kept on the
// profile as `serverPresets.<server id>`, which every reader of the current
// preset has loaded already, so knowing it costs no read. A server without one
// uses the current preset (`gameSettings.loadoutPreset`).
import {
	PRESET_ID_MAX,
	type SetServerPresetResponse,
} from "@hype/contracts/loadout-presets";
import { GameServerModel, ProfileModel } from "@hype/db";

import { LISTED_SERVERS } from "../servers/servers-live";
import { InventoryError } from "./errors";
import type { Owner } from "./items";
import { assertOwnPreset } from "./presets/list";

export interface ServerPreset {
	/** The last write: an older switch never overrides a newer one. */
	at: Date;
	preset: number;
}

type LinkedProfile = { serverPresets?: unknown } | null | undefined;

/** Server id → preset, of a document (a Map) or a lean read (an object). */
function entriesOf(profile: LinkedProfile): [string, ServerPreset][] {
	const links = profile?.serverPresets;
	if (!links) {
		return [];
	}
	const entries: [string, ServerPreset][] =
		links instanceof Map
			? [...links]
			: Object.entries(links as Record<string, ServerPreset>);
	return entries.filter(
		([, link]) =>
			Number.isInteger(link?.preset) &&
			link.preset >= 0 &&
			link.preset <= PRESET_ID_MAX
	);
}

/** The preset the player tied to `server`, with when; null without one. */
export function serverLink(
	profile: LinkedProfile,
	server: { _id: unknown } | null | undefined
): ServerPreset | null {
	if (!(server && profile?.serverPresets)) {
		return null;
	}
	const id = String(server._id);
	return entriesOf(profile).find(([key]) => key === id)?.[1] ?? null;
}

export const linkedPreset = (
	profile: LinkedProfile,
	server: { _id: unknown } | null | undefined
): number | null => serverLink(profile, server)?.preset ?? null;

/** Every preset tied to a server, by server id; undefined without one. */
export function serverPresetsOf(
	profile: LinkedProfile
): Record<string, number> | undefined {
	const entries = entriesOf(profile);
	return entries.length > 0
		? Object.fromEntries(entries.map(([id, { preset }]) => [id, preset]))
		: undefined;
}

export async function saveServerPreset(
	owner: Owner,
	serverId: string,
	link: ServerPreset
): Promise<void> {
	await ProfileModel.updateOne(
		{ userId: owner.userId },
		{ $set: { [`serverPresets.${serverId}`]: link } }
	);
}

/** The website's choice; null uses the current preset on that server again. */
export async function setServerPreset(
	owner: Owner,
	serverId: string,
	preset: number | null
): Promise<SetServerPresetResponse> {
	// The path takes capitals too; the game looks the id up as it is stored.
	const id = serverId.toLowerCase();
	if (preset === null) {
		// Also for a server that is gone, so nothing stays behind.
		await ProfileModel.updateOne(
			{ userId: owner.userId },
			{ $unset: { [`serverPresets.${id}`]: 1 } }
		);
		return { preset, serverId: id };
	}
	if (!(await GameServerModel.exists({ _id: id, ...LISTED_SERVERS }))) {
		throw new InventoryError(404, "NOT_FOUND", "That server does not exist.");
	}
	await assertOwnPreset(owner.userId, preset);
	await saveServerPreset(owner, id, { at: new Date(), preset });
	return { preset, serverId: id };
}

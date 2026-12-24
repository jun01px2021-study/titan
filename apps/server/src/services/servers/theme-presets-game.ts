// The map theme presets as an admin in the game uses them (`!themes`,
// titantf/titan#1857). A preset and "every server" reach all servers, so the
// website checks here what the server cannot be trusted with: that the server
// is one of ours and that this player may do it on every one of them.
import { hasRole } from "@hype/auth/lib/roles";
import { ProfileModel } from "@hype/db";
import { isAllServers } from "@hype/db/lib/server-scope";
import type {
	MapThemePresetSaveBody,
	MapThemePresetsResponse,
} from "@hype/game-contract";

import { badRequest, forbidden } from "../../lib/errors";
import type { LogActor } from "../admin/logs";
import { hasCapability } from "../game/core/trust";
import type { GameServerCtx } from "../game/core/types";
import { staffRights } from "../game/server-admin/roles";
import {
	changeThemePreset,
	chooseThemeEverywhere,
	createThemePreset,
	deleteThemePreset,
	gameThemePresets,
	type PresetSource,
} from "./theme-presets";

/** SourceMod's flag for changing the settings of a server, as `sm_theme` needs. */
const CONFIG_FLAG = "i";

const sourceOf = (server: GameServerCtx): PresetSource => ({
	hostname: server.name,
});

/** The admin on the server, when they may change something for every server. */
async function adminOf(
	server: GameServerCtx,
	steamId: string,
	now = new Date()
): Promise<LogActor> {
	if (!hasCapability(server, "admin")) {
		throw forbidden("This server cannot change the themes of the others.");
	}
	const [rights, profile] = await Promise.all([
		staffRights(steamId, null, now, server),
		ProfileModel.findOne({ steamId })
			.select({ name: 1, userId: 1 })
			.lean<{ name?: string | null; userId?: LogActor["id"] }>(),
	]);
	const admin =
		rights.flags.includes(CONFIG_FLAG) || hasRole(rights.siteRole, "admin");
	if (!(admin && isAllServers(rights.servers))) {
		throw forbidden("You may not do that on every server.");
	}
	return {
		id: profile?.userId ?? null,
		name: profile?.name || steamId,
		steamId,
	};
}

async function savePreset(
	actor: LogActor,
	{ look, name, title }: MapThemePresetSaveBody,
	source: PresetSource
) {
	if (name) {
		if (!(look || title)) {
			throw badRequest("There is nothing to change.");
		}
		return await changeThemePreset(actor, name, { look, title }, source);
	}
	if (!(look && title)) {
		throw badRequest("A new preset needs a name and a look.");
	}
	return await createThemePreset(actor, { look, title }, source);
}

/** A new preset, another look or another title, from the menu in the game. */
export async function savePresetInGame(
	server: GameServerCtx,
	body: MapThemePresetSaveBody
): Promise<MapThemePresetsResponse & { saved: string }> {
	const actor = await adminOf(server, body.steamId);
	const preset = await savePreset(actor, body, sourceOf(server));
	return { ...(await gameThemePresets()), saved: preset.name };
}

export async function deletePresetInGame(
	server: GameServerCtx,
	{ name, steamId }: { name: string; steamId: string }
): Promise<MapThemePresetsResponse> {
	const actor = await adminOf(server, steamId);
	await deleteThemePreset(actor, name, sourceOf(server));
	return await gameThemePresets();
}

/** One theme for every map of every server. */
export async function chooseEverywhereInGame(
	server: GameServerCtx,
	{ steamId, theme }: { steamId: string; theme: string }
): Promise<number> {
	const actor = await adminOf(server, steamId);
	return await chooseThemeEverywhere(actor, theme, sourceOf(server));
}

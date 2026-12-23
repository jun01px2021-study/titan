// Auto seed (#1691): the extra XP of one player on one server, read inside the
// playtime transaction (one database call at a time), and what ./service
// shares with it.
import type { AutoSeedRules } from "@hype/contracts/auto-seed";
import {
	AutoSeedModel,
	GameServerModel,
	type mongoose,
	SERVERS_CONFIG_KEY,
	ServersConfigModel,
} from "@hype/db";

import { isLive } from "../live-state/state";
import { loadLive } from "../live-state/store";
import type { LiveState } from "../live-state/types";
import { boostPercent, parseAutoSeedRules, SEEDER_FRESH_MS } from "./rules";

type ObjectId = mongoose.Types.ObjectId;

/** Idle servers, and the modes where titan-players puts AFK players in spectator (#1210). */
const NO_HELP_RE =
	/\b(?:idle|slender|saxton|vsh|freak fortress|ff2|death ?run|dodgeball|prop ?hunt)\b/i;
const NO_HELP_MAP_RE =
	/^(?:arena|db|deathrun|dr|ff2|ph|sf2|slender|tfdb|vsh)_/i;

export async function autoSeedRules(): Promise<AutoSeedRules> {
	const doc = await ServersConfigModel.findOne({ key: SERVERS_CONFIG_KEY })
		.select({ autoSeed: 1 })
		.lean();
	return parseAutoSeedRules(doc?.autoSeed);
}

/**
 * A server an AFK player cannot help: an idle server, where being AFK is the
 * point, or a mode that puts them in spectator, where they earn no XP either.
 */
export const afkIsNoHelp = (
	map: string,
	tags: readonly string[],
	...names: string[]
): boolean =>
	NO_HELP_MAP_RE.test(map) ||
	[...tags, ...names].some((text) => NO_HELP_RE.test(text));

/** People who are not AFK (bots and connecting players are in neither number). */
export const activeOf = (live: LiveState): number =>
	Math.max(0, live.players - live.playerList.filter((p) => p.afk).length);

/**
 * The extra XP in percent for a player on `serverId` now, 0 without one: the
 * account asked in the last 10 minutes, is on the server it was sent to (or
 * asked from), and that server still needs players.
 */
export async function autoSeedXpRate(
	userId: ObjectId | string,
	serverId: ObjectId | string,
	now: Date
): Promise<{ percent: number; rules: AutoSeedRules } | null> {
	const row = await AutoSeedModel.findOne({
		askedAt: { $gt: new Date(now.getTime() - SEEDER_FRESH_MS) },
		userId,
	}).lean();
	const here = String(serverId);
	if (
		!row ||
		(String(row.currentServerId) !== here &&
			String(row.targetServerId) !== here)
	) {
		return null;
	}
	const node = await GameServerModel.findById(serverId)
		.select({ alias: 1, tags: 1 })
		.lean();
	const live = node ? (await loadLive([node._id])).get(here) : undefined;
	if (!(node && live && isLive(live, now))) {
		return null;
	}
	const rules = await autoSeedRules();
	const percent = boostPercent(
		{
			active: activeOf(live),
			free: 0,
			id: here,
			idle: afkIsNoHelp(
				live.map,
				node.tags ?? [],
				node.alias ?? "",
				live.hostname
			),
			kept: 0,
			locked: live.locked,
			name: "",
			region: "",
			roundRunning: false,
			seeders: 0,
			slots: live.slots,
			usual: 0,
		},
		rules
	);
	return percent > 0 ? { percent, rules } : null;
}

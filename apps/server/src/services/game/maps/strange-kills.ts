// Kills on Strange items (#316): counted from the `maps.kills` batches the game
// servers send anyway, inside the event's own transaction, so one batch counts
// once however often it is sent. The plugin leaves out every kill in which a
// bot killed or died, autoplay, feign deaths and MvM; the handler (./index.ts)
// takes only official servers on which play counts.
import { presetOfLayer } from "@hype/contracts/loadout-presets";
import {
	InventoryItemModel,
	LoadoutSlotModel,
	type mongoose,
	ProfileModel,
} from "@hype/db";
import type { MapKillRow } from "@hype/game-contract";

import { addStrangeKills } from "../../inventory/item-gateway-strange";
import { NOT_WRAPPED } from "../../inventory/wrapped";
import { activePreset } from "../items/common";
import type { StrangeCount } from "./strange-proof";

type ObjectId = mongoose.Types.ObjectId;

interface StrangeCopy {
	_id: ObjectId;
	itemId: ObjectId;
	strange: { kills: number };
	userId: ObjectId;
}

interface WornSlot {
	inventoryId?: ObjectId | null;
	itemId: ObjectId;
	preset: number;
	userId: ObjectId;
}

interface Player {
	kills: number;
	preset: number;
}

/** Kills per SteamID; a suicide is not a kill. */
function killsBySteamId(rows: readonly MapKillRow[]): Map<string, number> {
	const kills = new Map<string, number>();
	for (const { killer, victim } of rows) {
		if (killer && killer.steamId !== victim.steamId) {
			kills.set(killer.steamId, (kills.get(killer.steamId) ?? 0) + 1);
		}
	}
	return kills;
}

/** The kills and the preset in use on `server` of each killer with an account, by user id. */
async function playersOf(
	kills: ReadonlyMap<string, number>,
	session: mongoose.ClientSession,
	server?: { _id: unknown }
): Promise<Map<string, Player>> {
	const profiles = await ProfileModel.find(
		{ steamId: { $in: [...kills.keys()] } },
		{
			"gameSettings.loadoutPreset": 1,
			serverPresets: 1,
			steamId: 1,
			userId: 1,
		},
		{ session }
	).lean();
	return new Map(
		profiles.flatMap((profile) =>
			profile.userId
				? [
						[
							String(profile.userId),
							{
								kills: kills.get(profile.steamId) ?? 0,
								preset: activePreset(profile, server),
							},
						] as const,
					]
				: []
		)
	);
}

/**
 * The Strange copy a slot holds: the one that was picked. A slot from before
 * copies were picked (#1621), or whose copy is gone, knows only the item: then
 * the owner's first Strange copy of it.
 */
function strangeIn(
	slot: WornSlot,
	strange: readonly StrangeCopy[],
	ownPicks: ReadonlySet<string>
): StrangeCopy | undefined {
	const mine = strange.filter(
		(copy) => String(copy.userId) === String(slot.userId)
	);
	const picked = String(slot.inventoryId ?? "");
	return ownPicks.has(`${slot.userId} ${picked}`)
		? mine.find((copy) => String(copy._id) === picked)
		: mine.find((copy) => String(copy.itemId) === String(slot.itemId));
}

/** The picks that are still in their owner's inventory: "<user id> <copy id>". */
async function picksStillOwned(
	slots: readonly WornSlot[],
	session: mongoose.ClientSession
): Promise<Set<string>> {
	const ids = slots.flatMap((slot) => slot.inventoryId ?? []);
	if (ids.length === 0) {
		return new Set();
	}
	const rows = await InventoryItemModel.find(
		{ _id: { $in: ids } },
		{ userId: 1 },
		{ session }
	).lean<{ _id: ObjectId; userId: ObjectId }[]>();
	return new Set(rows.map((row) => `${row.userId} ${row._id}`));
}

/**
 * Add each killer's kills to the Strange copies in the loadout preset they use
 * on `server` (a copy in two slots counts once). Answers how many copies got
 * kills, and tells `note` their new counts. Players without a Strange item cost
 * one indexed lookup for the whole batch.
 */
export async function countStrangeKills(
	rows: readonly MapKillRow[],
	session: mongoose.ClientSession,
	server?: { _id: unknown },
	note?: (items: StrangeCount[]) => void
): Promise<number> {
	const kills = killsBySteamId(rows);
	if (kills.size === 0) {
		return 0;
	}
	const players = await playersOf(kills, session, server);
	const userIds = [...players.keys()];
	const strange = await InventoryItemModel.find(
		{
			"strange.at": { $exists: true },
			userId: { $in: userIds },
			...NOT_WRAPPED,
		},
		{ itemId: 1, "strange.kills": 1, userId: 1 },
		{ session, sort: { _id: 1 } }
	).lean<StrangeCopy[]>();
	if (strange.length === 0) {
		return 0;
	}
	const slots = await LoadoutSlotModel.find(
		{
			itemId: { $in: strange.map((copy) => copy.itemId) },
			userId: { $in: strange.map((copy) => copy.userId) },
		},
		{ inventoryId: 1, itemId: 1, preset: 1, userId: 1 },
		{ session }
	).lean<WornSlot[]>();
	const worn = slots.filter(
		(slot) =>
			players.get(String(slot.userId))?.preset === presetOfLayer(slot.preset)
	);
	const ownPicks = await picksStillOwned(worn, session);
	const counted = new Map<string, StrangeCopy>();
	for (const slot of worn) {
		const copy = strangeIn(slot, strange, ownPicks);
		if (copy) {
			counted.set(String(copy._id), copy);
		}
	}
	if (counted.size === 0) {
		return 0;
	}
	const added = [...counted.values()].map((copy) => ({
		copy,
		kills: players.get(String(copy.userId))?.kills ?? 0,
	}));
	await addStrangeKills(
		added.map(({ copy, kills: more }) => ({
			kills: more,
			rowId: copy._id,
			userId: copy.userId,
		})),
		session
	);
	note?.(
		added.map(({ copy, kills: more }) => ({
			itemId: String(copy.itemId),
			kills: more,
			total: copy.strange.kills + more,
		}))
	);
	return counted.size;
}

// `items.weapon.keep` (#1348): a player picked up a weapon an MvM robot, giant
// robot or Legend dropped (titan-robotweapons, titan-legends). The weapon
// becomes a real inventory copy:
// - the definition is one StoreItem per kept weapon name and rarity (#1656),
//   found by its `weaponKey` `<source>:<defindex>:<title>:<rarity>` and made on
//   the first keep (../../inventory/kept-weapon-def.ts), so a copy shows its own
//   rarity wherever items do; it can be traded, listed and given (#1718)
//   until it breaks (../../inventory/broken.ts);
// - the copy carries the weapon exactly as it dropped as its per-copy
//   `weapon` (KeptWeapon), so two copies of one name keep their own stats;
//   a robot's or giant's weapon also keeps how worn it was (#1599; wear after
//   that is ./weapon-wear.ts), a Legend's weapon never wears; its tier and
//   the robot that dropped it (#1656) and the map, mission and wave it dropped
//   on (#1652) can only be saved here;
// - it is a game drop: item history and drops feed with origin `drop`, and
//   one found-items entry (method `drop`) in the event transaction, seen in
//   game when the player is here (the plugin prints the chat line from the
//   result), otherwise waiting for the website or the next join;
// - the weapon of a giant robot is also a chance of a pet egg (#2001).
import { WEAPON_DURABILITY } from "@hype/contracts/weapon-wear";
import {
	itemsWeaponKeep,
	type KeptWeapon,
	type KeptWeaponFrom,
} from "@hype/game-contract";

import type { CauseServer } from "../../inventory";
import { itemRefs } from "../../inventory/found";
import { createCopies } from "../../inventory/item-gateway";
import {
	ensureKeptWeaponDef,
	keptWeaponKey,
} from "../../inventory/kept-weapon-def";
import { weaponRarity } from "../../inventory/weapon-rarity";
import { addGameFound, type GameFound, recordGameFound } from "../core/found";
import { causeServer } from "../core/item-cause";
import { registerEvent } from "../core/registry";
import { dropEggs } from "../economy/egg-drops";
import { ownerOf } from "./common";

/**
 * The wear a copy is stored with: what the plugin sent, held to its source's
 * maximum. Nothing sent, or a weapon that never wears: nothing stored, which
 * reads as full (or as no wear at all). Never 0: a worn out weapon breaks in
 * game, it is not picked up.
 */
function storedWear(
	weapon: KeptWeapon
): Pick<KeptWeapon, "durability" | "maxDurability"> {
	const fresh = WEAPON_DURABILITY[weapon.source];
	if (!fresh || weapon.maxDurability === 0) {
		return {};
	}
	const max = Math.min(weapon.maxDurability ?? fresh, fresh);
	return {
		...(weapon.durability === undefined
			? {}
			: { durability: Math.min(Math.max(weapon.durability, 1), max) }),
		...(weapon.maxDurability === undefined ? {} : { maxDurability: max }),
	};
}

/** Where it dropped, with the server the pickup came from (#1652). */
const storedFrom = (from: KeptWeaponFrom, server: CauseServer) => ({
	...(from.carrier === undefined ? {} : { carrier: from.carrier }),
	map: from.map,
	...(from.mission === undefined ? {} : { mission: from.mission }),
	serverId: server.id,
	serverName: server.name,
	...(from.wave === undefined ? {} : { wave: from.wave }),
});

/** The weapon as stored on the copy: the payload's fields, its rarity always, its wear held to range. */
export const storedWeapon = (
	weapon: KeptWeapon,
	server: CauseServer
): KeptWeapon => ({
	attrs: weapon.attrs.map((attr) => ({ id: attr.id, value: attr.value })),
	classType: weapon.classType,
	defindex: weapon.defindex,
	entityClass: weapon.entityClass,
	...(weapon.from === undefined
		? {}
		: { from: storedFrom(weapon.from, server) }),
	rarity: weaponRarity(weapon),
	...(weapon.robot === undefined
		? {}
		: {
				robot: {
					attrs: weapon.robot.attrs.map((attr) => ({
						id: attr.id,
						value: attr.value,
					})),
					health: weapon.robot.health,
					model: weapon.robot.model,
					scale: weapon.robot.scale,
				},
			}),
	...(weapon.scale === undefined ? {} : { scale: weapon.scale }),
	slot: weapon.slot,
	source: weapon.source,
	...(weapon.tier === undefined ? {} : { tier: weapon.tier }),
	title: weapon.title,
	...storedWear(weapon),
});

export function registerWeaponEvents(): void {
	registerEvent(itemsWeaponKeep, async (ctx, payload, session) => {
		const owner = ownerOf(ctx);
		const server = await causeServer(ctx);
		const weapon = storedWeapon(payload, server);
		const def = await ensureKeptWeaponDef(weapon, session);
		const [ids] = await createCopies(
			[{ itemId: def._id, owner, quantity: 1, weapon }],
			{
				activity: `kept-weapon-${weapon.source}`,
				origin: "drop",
				ref: { id: ctx.gameEventId, type: "GameEvent" },
				server,
			},
			session
		);
		const inventoryId = ids?.[0];
		if (!inventoryId) {
			return ctx.reject("INTERNAL", "Kept weapon copy was not created");
		}
		ctx.budget("itemsOut", 1);
		const found: GameFound[] = [];
		addGameFound(found, { method: "drop" }, itemRefs([inventoryId], def._id));
		await recordGameFound(ctx, owner, found);
		if (weapon.source === "giant") {
			await dropEggs(ctx, "specialRobot", [owner.steamId]);
		}
		ctx.touch(owner.steamId, "inventory");
		ctx.audit({
			inventoryId: String(inventoryId),
			keptWeapon: keptWeaponKey(weapon),
		});
		return {
			inventoryId: String(inventoryId),
			name: def.name,
			quality: def.quality,
		};
	});
}

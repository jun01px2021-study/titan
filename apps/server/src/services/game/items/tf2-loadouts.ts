// The TF2 loadouts a player wears in game (#1726), as the game server reads
// them: every item with every field, looks only. A slot with a kept MvM
// weapon in the active preset is marked, because that weapon wins.

import {
	type Loadout,
	loadoutContract,
} from "@hype/contracts/tf2-creations/loadout";
import { LOADOUT_SLOTS } from "@hype/contracts/tf2-creations/loadout-item";
import { spellById } from "@hype/contracts/tf2-creations/spells";
import { GOLDEN_PAN, goldWeapon } from "@hype/contracts/tf2-items/gold";
import { paintById } from "@hype/contracts/tf2-trading/paints";
import { WEAPON_CLASSES, weaponClassOf } from "@hype/contracts/weapon-loadout";
import { type mongoose, Tf2CreationModel } from "@hype/db";
import {
	TF2_LOADOUT_LIST_MAX,
	type Tf2LoadoutItem,
	type Tf2LoadoutsResponse,
	type Tf2SavedLoadoutsResponse,
} from "@hype/game-contract";

import { isFlagEnabled } from "../../core/flags";
import { gameWeapons } from "../../inventory/loadout-weapons";
import { wornLoadouts } from "../../tf2/creations/active";

type Id = string | mongoose.Types.ObjectId;
type Item = Loadout["Payload"]["items"][number];

const NO_STYLE = -1;
const GOLD_STYLE = 1;

/** The number and style of an item, and whether it is Australium. A stock
 * weapon is gold only under its twin's number, and the Golden Frying Pan only
 * with its first style set. */
function gameLook(
	item: Item
): Pick<Tf2LoadoutItem, "australium" | "defindex" | "style"> {
	const { defindex, style } = item;
	const gold = item.australium ? goldWeapon(defindex) : undefined;
	if (gold) {
		return { australium: true, defindex: gold.defindex, style: GOLD_STYLE };
	}
	const unset = defindex === GOLDEN_PAN ? 0 : NO_STYLE;
	return { australium: false, defindex, style: style ?? unset };
}

function gameItem(item: Item, keptWeapon: boolean): Tf2LoadoutItem {
	return {
		...gameLook(item),
		festive: item.festive ?? false,
		keptWeapon,
		killstreak: item.killstreak ?? 0,
		killstreaker: item.killstreaker ?? 0,
		paint: item.paint ?? 0,
		paint2: item.paint === undefined ? 0 : (paintById(item.paint)?.blu ?? 0),
		sheen: item.sheen ?? 0,
		skin: item.skin ?? 0,
		slot: item.slot,
		spells: (item.spells ?? []).flatMap((id) => {
			const spell = spellById(id);
			return spell ? [{ attribute: spell.attribute, value: spell.value }] : [];
		}),
		unusual: item.unusual ?? 0,
		wear: item.wear ?? 0,
	};
}

/** The preset's active loadouts; none while they are switched off everywhere. */
export async function gameTf2Loadouts(
	userId: Id,
	preset: number
): Promise<Tf2LoadoutsResponse> {
	if (!(await isFlagEnabled("wearLoadouts"))) {
		return { enabled: false, loadouts: [] };
	}
	const worn = await wornLoadouts(userId, preset);
	if (worn.length === 0) {
		return { enabled: true, loadouts: [] };
	}
	const kept = new Set(
		(await gameWeapons(userId, preset)).map(
			({ classType, slot }) => `${classType}:${LOADOUT_SLOTS[slot]}`
		)
	);
	const loadouts = worn.flatMap(({ class: tfClass, record }) => {
		const classType = WEAPON_CLASSES.find(
			({ id }) => id === tfClass
		)?.classType;
		// Checked when it was saved; one the rules no longer allow stays off.
		const payload = loadoutContract.payload.safeParse(record.payload);
		if (!(classType && payload.success)) {
			return [];
		}
		const { items } = payload.data as Loadout["Payload"];
		return [
			{
				classType,
				items: items.map((item) =>
					gameItem(item, kept.has(`${classType}:${item.slot}`))
				),
				name: record.name,
				slug: record.slug,
			},
		];
	});
	return { enabled: true, loadouts };
}

/** The player's own loadouts of one class, last edited first; the one the
 * preset wears is marked. */
export async function savedTf2Loadouts(
	userId: Id,
	classType: number,
	preset: number
): Promise<Tf2SavedLoadoutsResponse> {
	const tfClass = weaponClassOf(classType)?.id;
	const [rows, worn] = await Promise.all([
		Tf2CreationModel.find(
			{ kind: loadoutContract.kind, "payload.class": tfClass, userId },
			{ name: 1, slug: 1 }
		)
			.sort({ updatedAt: -1, _id: -1 })
			.limit(TF2_LOADOUT_LIST_MAX)
			.lean(),
		wornLoadouts(userId, preset),
	]);
	const active = new Set(worn.map(({ record }) => record.slug));
	return {
		loadouts: rows.map(({ name, slug }) => ({
			active: active.has(slug),
			name,
			slug,
		})),
	};
}

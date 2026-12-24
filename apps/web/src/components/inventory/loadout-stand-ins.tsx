// What a slot of the loadout page shows when it is not a TF2 item picked there
// (#1726): a weapon kept in MvM, or the player's own Steam item.

import type { EquippedItem } from "@hype/contracts/tf2-steam";
import type { WeaponCopy } from "@hype/contracts/weapon-loadout";

import { QualityTag } from "@/components/items/item-image";
import { ItemTile } from "@/components/items/item-tile";
import {
	TF2_UNIQUE,
	TF2_UNUSUAL,
	Tf2ItemTile,
	Tf2NameTile,
} from "@/components/items/tf2-item-tile";
import { WeaponWearLine, wearText } from "@/components/items/weapon-wear";
import type { SlotStandIn } from "@/components/tf2/loadout-slots";

import { weaponImage } from "./use-weapon-loadout";

/** A kept weapon with its rarity and wear: it goes first in game. */
export function keptStandIn(copy: WeaponCopy): SlotStandIn {
	const wear = copy.wear ? `, ${wearText(copy.wear)}` : "";
	return {
		name: copy.name,
		note: (
			<>
				<QualityTag quality={copy.quality} />
				<WeaponWearLine
					className="text-[11px] leading-tight"
					wear={copy.wear}
				/>
			</>
		),
		picture: (
			<ItemTile
				item={{ ...copy, image: weaponImage(copy) }}
				size="fill"
				tooltip={false}
			/>
		),
		says: `${copy.quality} ${copy.name}${wear}`,
	};
}

/** What the player has equipped in TF2 itself. */
export function ownStandIn(item: EquippedItem): SlotStandIn {
	return {
		name: item.name,
		note: (
			<span className="block truncate text-[11px] text-muted-foreground">
				Your own
			</span>
		),
		picture: item.icon ? (
			<Tf2ItemTile
				icon={item.icon}
				name={item.name}
				paint={item.paint}
				tone={item.unusual === undefined ? TF2_UNIQUE : TF2_UNUSUAL}
			/>
		) : (
			<Tf2NameTile name={item.name} />
		),
		says: `${item.name}, your own`,
	};
}

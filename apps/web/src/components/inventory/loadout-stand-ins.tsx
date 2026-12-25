// What a slot of the loadout page shows when it is not a TF2 item picked there
// (#1726): a weapon kept in MvM, or the player's own Steam item.

import type { EquippedItem } from "@hype/contracts/tf2-steam";
import type { WeaponCopy } from "@hype/contracts/weapon-loadout";
import type { ClassCatalog } from "@hype/tf-stage";

import { QualityTag } from "@/components/items/item-image";
import { ItemTile } from "@/components/items/item-tile";
import { Tf2ItemTile, Tf2NameTile } from "@/components/items/tf2-item-tile";
import { WeaponWearLine, wearText } from "@/components/items/weapon-wear";
import { cardName, qualityById, wornTone } from "@/components/tf2/item-quality";
import type { KitItem } from "@/components/tf2/loadout-kit";
import type { SlotStandIn } from "@/components/tf2/loadout-slots";
import { useLookNames } from "@/components/tf2/use-look-names";
import { wornFigure } from "@/components/tf2/worn-figure";
import { wornLook, wornWords } from "@/components/tf2/worn-look";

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

/** Where TF2 wears an item, as its card says it. */
const PLACES: Partial<Record<EquippedItem["position"], string>> = {
	building: "Building",
	melee: "Melee",
	pda: "PDA",
	pda2: "Watch",
	primary: "Primary",
	secondary: "Secondary",
};

const asPick = (item: EquippedItem): KitItem => ({
	...item,
	quality: qualityById(item.quality),
});

/** The player's own item, with what it has on it. */
function OwnTile({
	catalog,
	icon,
	item,
}: {
	catalog: ClassCatalog | null;
	icon: string;
	item: EquippedItem;
}) {
	const pick = asPick(item);
	const names = useLookNames(pick.skin === undefined ? [] : [pick])(
		item.slot,
		pick
	);
	return (
		<Tf2ItemTile
			figure={wornFigure(catalog, pick)}
			icon={names.picture ?? icon}
			look={wornLook(pick, { ...names, effect: item.unusualName })}
			name={cardName(pick, item.name, names.skin)}
			paint={item.paint}
			slot={PLACES[item.position]}
			tone={wornTone(pick)}
		/>
	);
}

/** What the player has equipped in TF2 itself. `catalog` is their class's. */
export function ownStandIn(
	item: EquippedItem,
	catalog: ClassCatalog | null
): SlotStandIn {
	const pick = asPick(item);
	const look = wornLook(pick, { effect: item.unusualName });
	return {
		name: item.name,
		note: (
			<span className="block truncate text-[11px] text-muted-foreground">
				Your own
			</span>
		),
		picture: item.icon ? (
			<OwnTile catalog={catalog} icon={item.icon} item={item} />
		) : (
			<Tf2NameTile name={item.name} />
		),
		says: `${wornWords(cardName(pick, item.name), look, item.paint)}, your own`,
	};
}

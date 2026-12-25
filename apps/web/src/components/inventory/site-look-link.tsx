import { siteItemOfFunction } from "@hype/contracts/site-items";

import { EquipButton, type EquipItem } from "./equip-button";

/** A site look is worn at once, so there is no slot to ask for. */
const noStep = () => undefined;

/** Put a site look (#933) on right here. Nothing for any other item. */
export const SiteLookButton = ({ item }: { item: EquipItem }) =>
	siteItemOfFunction(item.function) ? (
		<EquipButton item={item} onEquip={noStep} />
	) : null;

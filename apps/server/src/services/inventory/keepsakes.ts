// Items their owner can never delete (isKeepsakeItem,
// @hype/contracts/item-schema): what the refusal says.
import {
	isEarnedReward,
	type KeepsakeFields,
} from "@hype/contracts/item-schema";
import { isPetType } from "@hype/contracts/pets";

export function notDeletableMessage(item: KeepsakeFields): string {
	if (isPetType(item.type)) {
		return "Pets can't be deleted.";
	}
	if (item.titleKey) {
		return "Awarded titles can't be deleted.";
	}
	return isEarnedReward(item)
		? "Rewards you earned can't be deleted."
		: "Badges, medals and bounty heads can't be deleted.";
}

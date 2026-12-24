// Items their owner can never delete (isKeepsakeItemType,
// @hype/contracts/item-schema): what the refusal says.
import { isPetType } from "@hype/contracts/pets";

export const notDeletableMessage = (type: string | null | undefined): string =>
	isPetType(type)
		? "Pets can't be deleted."
		: "Badges, medals and bounty heads can't be deleted.";

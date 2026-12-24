import type { ItemTagKind } from "@hype/contracts/item-tags";

/** What the site says about each tag (#1358). */
export const ITEM_TAG_WORDS: Record<
	ItemTagKind,
	{
		button: string;
		card: string;
		field: string;
		placeholder: string;
		removed: string;
		remove: string;
		what: string;
	}
> = {
	description: {
		button: "Write description",
		card: "Writes a line of your own on one of your items.",
		field: "Your description",
		placeholder: "Won in the last round on Hightower",
		remove: "Hold to remove description",
		removed: "Your description is gone from the item.",
		what: "Writes a line of your own on one of your items. Everyone who looks at the item sees it in quotes. Writing again replaces it; you can remove it any time. The Description Tag is used up.",
	},
	name: {
		button: "Name item",
		card: "Gives one of your items a name of your own.",
		field: "Your name for it",
		placeholder: "Old Faithful",
		remove: "Hold to remove name",
		removed: "The item shows its own name again.",
		what: "Gives one of your items a name of your own. Everyone sees it in quotes, with the item's real name next to it. Naming it again replaces the name; you can remove it any time. The Naming Tag is used up.",
	},
};

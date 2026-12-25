// The switches of nine items that did not match how players get them (#2019).
// The list was decided on #2019; nothing else is touched, and nobody loses a
// copy. By item id: two of the names hold colour codes.
import {
	ALL_OFF,
	ALL_ON,
	type SwitchItemsReport,
	type SwitchPlan,
	switchItemsOnce,
} from "./switch-items";

/** Placeholders that stand for an amount in a list of rewards. */
const NO_GIFT_OR_TRADE = { isGiftable: false, isTradable: false } as const;

export const ITEM_RULES_PLAN: SwitchPlan = {
	id: "item-switches-2019",
	items: [
		// Badges are earned: they stay with the player.
		{
			id: "6b17c15cc0fdef37b62cd6fc",
			name: "Summer Wars 2017 Coin",
			set: ALL_OFF,
			type: "Badge",
		},
		{
			id: "6b17c15fc0fdef37b62cf7bb",
			name: "Killing Camp Battle Pass",
			set: ALL_OFF,
			type: "Badge",
		},
		{
			id: "6b17c160c0fdef37b62cf969",
			name: "Tour of Destruction Battle Pass",
			set: ALL_OFF,
			type: "Badge",
		},
		{
			id: "6b17c15fc0fdef37b62cf592",
			name: "Credits",
			set: NO_GIFT_OR_TRADE,
			type: "Display",
		},
		{
			id: "6b17c15fc0fdef37b62cf594",
			name: "XP",
			set: NO_GIFT_OR_TRADE,
			type: "Display",
		},
		{
			id: "6b17c15fc0fdef37b62cf597",
			name: "Gems",
			set: NO_GIFT_OR_TRADE,
			type: "Display",
		},
		{
			id: "6b17c160c0fdef37b62cf975",
			name: "Battle Pass XP",
			set: NO_GIFT_OR_TRADE,
			type: "Display",
		},
		// Sold in the shop, but made with every switch off.
		{
			id: "6b2b7d235d8a5b500c809ad9",
			name: "Name Tag: Umm...",
			set: ALL_ON,
			type: "Name Tag",
		},
		{
			id: "6b2c07f773a1abc413118dbc",
			name: "Gravestone Message: Error 404: Skill not found",
			set: ALL_ON,
			type: "Gravestone Message",
		},
	],
	reason: "Switches match how the item is earned, #2019",
};

export const switchItemRulesOnce = (): Promise<SwitchItemsReport | null> =>
	switchItemsOnce(ITEM_RULES_PLAN);

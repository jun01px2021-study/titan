// The Showdown (#274): challenge an enemy player to a 1v1. The game server runs
// it after the consume (titan-consumables showdown.sp), so an undelivered one is
// refunded. The numbers in the text are the constants of showdown.sp and of the
// game contract (domains/store/showdown.ts).
import type { ReleasedItemDef } from "./released-items";

export const SHOWDOWN_ID = 4995;

export const SHOWDOWN: ReleasedItemDef = {
	description:
		"Challenge a player of the other team to a 1v1. They get 20 seconds to accept. Then you both have full health, and for up to 90 seconds only you two can hurt each other and nobody can heal you. The winner gets 5,000 XP: at most 5 times in 24 hours, once with the same opponent, and only against a player of level 10 or higher who fights back. Used up only when the fight starts. One Showdown at a time on each server. Not in boss modes, MvM, Attack on Teufort or Dodgeball; refused and not spent there, during setup time, while you are dead or while another one runs.",
	function: "Item_Showdown",
	image: "art/items/showdown.webp",
	legacyId: SHOWDOWN_ID,
	name: "Showdown",
	price: 3999,
	quality: "Rare",
	type: "Consumable",
};

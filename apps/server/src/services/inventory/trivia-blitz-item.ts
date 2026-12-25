// Trivia Blitz (#1246), a server-wide party item. It goes on sale with the
// rest of RELEASED_ITEMS (released-items.ts).
import type { ReleasedItemDef } from "./released-items";

export const TRIVIA_BLITZ_ID = 5071;

/** Trivia Blitz (#1246): one question for the whole server, priced with the Hot Potato. */
export const TRIVIA_BLITZ: ReleasedItemDef = {
	description:
		"Asks the whole server a trivia question about TF2 or the world. The first player to type the right answer in chat within 30 seconds wins bonus XP. If nobody knows it, the answer is shown. Not usable in MvM, Attack on Teufort or Dodgeball.",
	function: "Item_TriviaBlitz",
	image: "art/items/trivia-blitz.webp",
	legacyId: TRIVIA_BLITZ_ID,
	name: "Trivia Blitz",
	price: 3999,
	quality: "Rare",
	type: "Consumable",
};

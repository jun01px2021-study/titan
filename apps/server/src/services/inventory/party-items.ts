// The consumables a whole server plays with (#1244 to #1247), and the zombies
// (#887, #1252). Each is described in its own file; RELEASED_ITEMS
// (released-items.ts) puts them on sale.
import { BOUNTY_BALLOON } from "./bounty-balloon-item";
import { CONGA_LINE } from "./conga-line-item";
import type { ReleasedItemDef } from "./released-items";
import { SIMON_SAYS } from "./simon-says-item";
import { TRIVIA_BLITZ } from "./trivia-blitz-item";
import { GRAVE_SURPRISE, ZOMBIE_HORDE_EGG } from "./zombie-items";

export const PARTY_ITEMS: ReleasedItemDef[] = [
	SIMON_SAYS,
	CONGA_LINE,
	TRIVIA_BLITZ,
	BOUNTY_BALLOON,
	ZOMBIE_HORDE_EGG,
	GRAVE_SURPRISE,
];

// Magic from the shop: the Spell Caller (#290), Chain Lightning (#270), Meteor
// Shower (#279) and Air Dive (#266). The game server delivers them after the API
// confirms the use (titan-consumables conjure.sp), so an undelivered one is
// refunded. Not spell-items.ts: those are the Halloween spells of the look (#1681).
// They go on sale with the rest of RELEASED_ITEMS (released-items.ts).
import type { ReleasedItemDef } from "./released-items";

export const SPELL_CALLER_ID = 4968;
export const CHAIN_LIGHTNING_ID = 4969;
export const METEOR_SHOWER_ID = 4970;
export const AIR_DIVE_ID = 4971;

/** Spell Caller (#290): one random Halloween spell to cast. */
export const SPELL_CALLER: ReleasedItemDef = {
	description:
		"Gives you one random Halloween spell to cast with your action key (H by default). Four times out of five it is a normal one: Fireball, Swarm of Bats, Healing Aura, Blast Jump or Invisibility. One time in five it is a rare one: Ball o' Lightning or Meteor Shower. Cast it within 30 seconds, or it casts itself where you look. The spell is lost if you die or the round ends first. One spell at a time. Refused and not spent while you still hold one, and in MvM, boss modes, Prop Hunt, Deathrun, Slender and Dodgeball.",
	function: "Item_SpellCaller",
	image: "art/items/spell-caller.webp",
	legacyId: SPELL_CALLER_ID,
	name: "Spell Caller",
	price: 3999,
	quality: "Rare",
	type: "Consumable",
};

/** Chain Lightning (#270): a strike that jumps from enemy to enemy. */
export const CHAIN_LIGHTNING: ReleasedItemDef = {
	description:
		"Lightning strikes the nearest enemy you can see for 150 damage, then jumps to up to four more enemies close to each other, a fifth weaker each time. It does not hit cloaked or disguised players, players who cannot be hurt, or anyone in a spawn room, and never your own team. Refused and not spent when no enemy is close enough and in sight, for a minute after anyone on the server used one, and in boss modes, Prop Hunt, Deathrun, Slender and Dodgeball.",
	function: "Item_ChainLightning",
	image: "art/items/chain-lightning.webp",
	legacyId: CHAIN_LIGHTNING_ID,
	name: "Chain Lightning",
	price: 3999,
	quality: "Rare",
	type: "Consumable",
};

/** Meteor Shower (#279): TF2's meteor spell on the ground the user aims at. */
export const METEOR_SHOWER: ReleasedItemDef = {
	description:
		"Rains burning meteors on the ground you aim at for 4 seconds. A ring on the ground shows the area, about the size of a large room, and each meteor does about 100 damage to the enemies near its impact. Your own team is safe. It stops if you die or change team. Refused and not spent when you aim at the sky, too far away or into a spawn room, for two minutes after anyone on the server used one, and in boss modes, Prop Hunt, Deathrun, Slender and Dodgeball.",
	function: "Item_MeteorShower",
	image: "art/items/meteor-shower.webp",
	legacyId: METEOR_SHOWER_ID,
	name: "Meteor Shower",
	price: 7999,
	quality: "Epic",
	type: "Consumable",
};

/** Air Dive (#266): swimming through the air for a short time. */
export const AIR_DIVE: ReleasedItemDef = {
	description:
		"Swim through the air for 15 seconds, as if the whole map were under water. Hold jump to rise, or look where you want to go and move. You can shoot as usual, and the fall when it wears off does not hurt. It ends early if you die or the round ends. Refused and not spent while you already swim in the air, and in boss modes, Prop Hunt, Deathrun, Slender and Dodgeball.",
	function: "Item_AirDive",
	image: "art/items/air-dive.webp",
	legacyId: AIR_DIVE_ID,
	name: "Air Dive",
	price: 2999,
	quality: "Uncommon",
	type: "Consumable",
};

/** The four items in id order. */
export const CONJURE_ITEMS: ReleasedItemDef[] = [
	SPELL_CALLER,
	CHAIN_LIGHTNING,
	METEOR_SHOWER,
	AIR_DIVE,
];

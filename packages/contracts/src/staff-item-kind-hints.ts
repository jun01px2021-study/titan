// What the game does with the function of each item kind, one plain sentence
// for the Staff Item Editor and the docs. Apart from ./staff-item-kinds: every
// page with an item card loads that file, and only staff read these.

import { BUILDING_TITLE_NAME_PREFIX } from "./building-titles";
import { PET_TITLE_NAME_PREFIX } from "./pets/title-item";
import { TITLE_NAME_PREFIX } from "./player-titles";
import type { ItemKindId } from "./staff-item-kinds";

export const ITEM_KIND_HINT: Readonly<Record<ItemKindId, string>> = {
	afkSprite: "The picture over the owner's head while they are AFK.",
	backbling: "What the owner wears on their back.",
	battleCall: "Played when the player calls a battle cry.",
	buildingTitle: `The colour of the title above the owner's Engineer buildings. The text is the item name after "${BUILDING_TITLE_NAME_PREFIX}".`,
	chargeReaction: "Played when the player charges with a shield as a Demoman.",
	chatDye: "The colour of the player's chat messages.",
	chest:
		"Opens into one random item. A plain chest drops items of its own quality.",
	consumable:
		"An effect the player triggers in the game. Only effects the plugin knows can be picked.",
	deathCry: "Played when the player dies.",
	deathRagdoll:
		"How a dead body looks: the owner's own, or those of the players they kill.",
	dispenserTheme:
		"Music looped by the player's dispenser. The length is how long one loop lasts.",
	emote: "The sprite shown above the player's head, or sprayed on a wall.",
	entranceTheme:
		"A sound for everyone on the server when the owner joins. Only the sounds in the titan-effects plugin play in game.",
	expPack: "Adds this much EXP when used. EXP packs are priced in gems.",
	giftCard: "Adds this many dollars of credits to the wallet when used.",
	medicCry: "Played when the player calls for a Medic.",
	mentionSound:
		"Played for the player when somebody mentions them, in game and on the site. At most 3 seconds.",
	miniHat: "The hat on the owner's pet or buildings.",
	nameDye: "The colour of the player's name on RED and on BLU.",
	nameTag:
		'The colour of the tag in chat. The tag text is the item name after "Name Tag: ".',
	other: "No effect of its own, or one of the special site items.",
	paintCan:
		"The paint in the can: a known paint, or a colour or gradient of its own. Used up on one name tag, title, trail or backbling.",
	petEgg:
		"What a pet hatches from. The odds of each egg are set in the site's code; one without a function gives any species.",
	petFood:
		"What a pet eats. How much each food fills is set in the site's code.",
	petTitle: `The colour of the title above the owner's pet. The text is the item name after "${PET_TITLE_NAME_PREFIX}".`,
	rem: "Music played at the end of a round.",
	roundMusic:
		"Music looped for the player while they fight outside their spawn room. Only the music in the titan-effects plugin plays in game.",
	roundStartMusic:
		"Music for everyone when a round starts, from one random owner. Only the music in the titan-effects plugin plays in game.",
	saySound:
		"A sound the owner plays for everyone by typing its word in the game chat. Only the sounds in the titan-saysounds plugin play in game.",
	spawnMusic:
		"Music looped for the player while they are in their team's spawn room. The length is how long one loop lasts.",
	spraySound:
		"The sound of the owner's sprays. Only the sounds in the titan-effects plugin play in game.",
	taunt:
		"A dance the player does in the game, by its name in the plugin. Only dances the servers have can be used.",
	tauntReaction: "Played when the player taunts.",
	title: `The colour of the title, or a gradient that moves or pulses. The title text is the item name after "${TITLE_NAME_PREFIX}".`,
	trail: "The sprite material drawn behind the player.",
	uberchargeReaction: "Played when the player's Medic uses an ubercharge.",
	upgradeMusic:
		"Music looped for the player while they are in an MvM upgrade station. The length is how long one loop lasts.",
};

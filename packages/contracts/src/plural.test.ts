// Item name plurals (#1463). The plugin runs the same cases in
// game/tf/addons/sourcemod/scripting/tests/test-titan-plural.sp.
import { describe, expect, test } from "bun:test";

import { pluralName } from "./plural";

const CASES: [string, string][] = [
	["Mystery Box", "Mystery Boxes"],
	["Lunch", "Lunches"],
	["Supply", "Supplies"],
	["Golden Key", "Golden Keys"],
	["Boots", "Boots"],
	["Stack of Chests", "Stacks of Chests"],
	["Basket of Eggs", "Baskets of Eggs"],
	["Reanimator", "Reanimators"],
	["Blow Kiss", "Blow Kisses"],
	["Titan Plus Access Pass", "Titan Plus Access Passes"],
	["Change Class", "Change Classes"],
	["Hot Potato", "Hot Potatoes"],
	["Golden Fez", "Golden Fezzes"],
	["Maple Leaf", "Maple Leaves"],
	["Pocket Knife", "Pocket Knives"],
	["Snowman", "Snowmen"],
	["Talisman", "Talismans"],
	["Paint Can: Ember", "Paint Cans: Ember"],
	["Legend Egg III", "Legend Eggs III"],
	["Winter Chest 2017", "Winter Chests 2017"],
	["Hat (Blue)", "Hats (Blue)"],
	["XP", "XP"],
	["Australium Gold", "Australium Gold"],
	["Gold ★★", "Gold ★★"],
	["10 Sets", "10 Sets"],
	["The Trial", "The Trial"],
	["MYSTERY BOX", "MYSTERY BOXES"],
	["SUPPLY CRATE", "SUPPLY CRATES"],
	["REM", "REMs"],
	["Fiancé", "Fiancés"],
	["", ""],
];

/**
 * The word that becomes plural in the item names of the live store (22 Dec
 * 2026, 3,540 names): first the words that need more than an "s", then the
 * rest. A new rule that breaks an old name fails here.
 */
const SPECIAL = `
	anomaly>anomalies blush>blushes box>boxes class>classes
	community>communities cry>cries fez>fezzes fish>fishes ivory>ivories
	jerry>jerries kiss>kisses legacy>legacies legendary>legendaries
	mercenary>mercenaries moss>mosses navy>navies pass>passes peach>peaches
	potato>potatoes roblox>robloxes ruby>rubies sky>skies thonkery>thonkeries
	tomato>tomatoes worry>worries yourself>yourselves
`;
const PLAIN = `
	admire ah alert almond alter amaranth ancient angel applause aqua
	aquamarine arcana archivist assassin asthethink auburn australium awooo
	azure bag ballot basket beanie bear beige beret bisque black
	blanchedalmond blindfold blob blond blue bolero bone booster bot bowler
	break brew brown bruh c call camo camp can cap card cat cerulean chainsaw
	chat chest chiffon chocolate circle civilian coal coat coin coldfront
	collector colour commando common conceited cone confetti contour
	contributor cool coral corrupted crate cream crimson crying curator cyan
	dance ded deflator device devil died dipper disc disgust display donor
	door dota down drab duck dune dusk dust e ease egg eight elite ember
	enthusiasm er everyone exalted expander explosion face fallen fedora fever
	finale firebrick flute forever fragment freelance freeze frozen fu fuchsia
	gainsboro genuine ghost gift giftapult goldenrod good gray greed green
	grey grinning groove gta hat haunted head heart hee hell hoarder honeydew
	hugg hurt immortal indigo injustice irritated it juice jun kaboom key
	khaki kick kid kobi koishihigh kwa lace larper laugh lavender lime line
	linen lul lunge machine made magenta malachite marine maroon me medal
	megaphone message midnight mint moccasin mono muskelmannbraun mythical
	nani nice niko no none noooo normal note nuke obsidian olive oof orange
	orchid out over owo pack paradise pat pepe pepega peru picker pickup ping
	pinged pink piñata plum poop popper practice print profit puce puff puke
	purple pwease rain rainbow rare reanimator red ree referee rem reuse rim
	ring rookie rose rtd rude sad safe sagiri salmon sanguine santa sapphire
	say scream sea seashell senpai set shake shoot shower sienna silk silver
	slate sleep smart smile smirk smoke smug snake snap snow sombrero soul
	special spell spin spirit spoonsad spray stack stare step stocking
	stockpot storm strange strangifier stripe strut sunburst sunrise sunset
	sword tag tan tape teal teleport test theme think thistle ticket tincture
	title toque torso tour trail turquoise u uh ultramarine umber uncommon
	unique unusual valve vampire velvet vintage violet violetred warp watchin
	wave weave what wheat whip white wizard wood woodland wrap yeet yellow
	yonder you
`;
const SPACES = /\s+/;
const wordsOf = (text: string) => text.trim().split(SPACES);

describe("pluralName", () => {
	test.each(CASES)("%p becomes %p", (name, plural) => {
		expect(pluralName(name)).toBe(plural);
	});

	test("every counted word of the live items", () => {
		const special = wordsOf(SPECIAL).map((pair) => pair.split(">"));
		expect(special.map(([word = ""]) => pluralName(word))).toEqual(
			special.map(([, plural = ""]) => plural)
		);
		const plain = wordsOf(PLAIN);
		expect(plain.map(pluralName)).toEqual(plain.map((word) => `${word}s`));
	});
});

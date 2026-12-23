// The plural of an item name, for every place that shows a count with it
// ("2 Epic Mystery Boxes", #1463). The game plugins have the same rules in
// game/tf/addons/sourcemod/scripting/include/titan/common/plural.inc: change
// both together.

/** Names that are a phrase or carry their own count: "The Trial", "10 Sets". */
const PHRASE = /^(?:an?|the|\d+)\s/i;
/** What follows the counted noun: "Paint Can: Ember", "Hat (Blue)", "Stack of Chests". */
const TAILS = [/: /, / [([]/, / (?:of|for|with) /];
/** A number at the end: "Winter Chest 2017", "Legend Egg III". */
const NUMBER_TAIL = / (?:\d+|[IVX]+)$/;
const LAST_WORD = /[A-Za-zÀ-ÿ]+$/;

/** Words with no plural of their own. */
const UNCOUNTED = new Set([
	"ammo",
	"armor",
	"armour",
	"gold",
	"metal",
	"money",
	"music",
	"series",
	"xp",
]);
/** Singular words in one "s"; every other word in one "s" is plural already. */
const SINGULAR_S = new Set([
	"bonus",
	"bus",
	"cactus",
	"campus",
	"canvas",
	"christmas",
	"circus",
	"gas",
	"iris",
	"lens",
	"octopus",
	"status",
	"virus",
	"walrus",
]);

/** [ending, letters it drops, letters it gets]; the first match wins. */
type Ending = readonly [RegExp, number, string];
const ENDINGS: readonly Ending[] = [
	[/child$/i, 0, "ren"],
	[/^person$/i, 4, "ople"],
	[/foot$/i, 3, "eet"],
	[/tooth$/i, 4, "eeth"],
	[/goose$/i, 4, "eese"],
	[/mouse$/i, 4, "ice"],
	[/(?:caiman|german|human|ottoman|roman|shaman|talisman)$/i, 0, "s"],
	[/man$/i, 2, "en"],
	[/sis$/i, 2, "es"],
	[/ss$/i, 0, "es"],
	[/s$/i, 0, ""],
	[/(?:epoch|iarch|loch|monarch|stomach|tech)$/i, 0, "s"],
	[/(?:fez|quiz|whiz)$/i, 0, "zes"],
	[/(?:x|z|ch|sh)$/i, 0, "es"],
	[/[^aeiou]y$/i, 1, "ies"],
	[/(?:calf|elf|half|hoof|leaf|loaf|scarf|sheaf|shelf|thief|wolf)$/i, 1, "ves"],
	[/(?:knife|life|wife)$/i, 2, "ves"],
	[
		/(?:echo|hero|mosquito|potato|tomato|tornado|torpedo|veto|volcano)$/i,
		0,
		"es",
	],
];

/** Shortest all-caps word that gets a capital "S": "CHESTS", but "REMs". */
const CAPS_WORD = 4;

function pluralWord(word: string): string {
	const lower = word.toLowerCase();
	if (UNCOUNTED.has(lower)) {
		return word;
	}
	const rule = SINGULAR_S.has(lower)
		? undefined
		: ENDINGS.find(([ending]) => ending.test(word));
	const drop = rule?.[1] ?? 0;
	const add = rule?.[2] ?? (SINGULAR_S.has(lower) ? "es" : "s");
	const caps =
		word === word.toUpperCase() && (word.length >= CAPS_WORD || add !== "s");
	return word.slice(0, word.length - drop) + (caps ? add.toUpperCase() : add);
}

/**
 * The plural of an item name. The counted noun changes, not what follows it:
 * "Stacks of Chests", "Paint Cans: Ember", "Legend Eggs III". Names that end
 * in a symbol or in letters other than Latin ones stay as they are.
 */
export function pluralName(name: string): string {
	if (PHRASE.test(name)) {
		return name;
	}
	let end = name.length;
	for (const tail of TAILS) {
		const at = name.slice(0, end).search(tail);
		if (at > 0) {
			end = at;
		}
	}
	const number = name.slice(0, end).search(NUMBER_TAIL);
	if (number > 0) {
		end = number;
	}
	return name.slice(0, end).replace(LAST_WORD, pluralWord) + name.slice(end);
}

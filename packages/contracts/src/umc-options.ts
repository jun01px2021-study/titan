/**
 * The options Ultimate Mapchooser reads in umc_mapcycle.txt, for the Multi-Mod
 * editor and for the check of a save (titantf/titan#1511). An option that is
 * not in this table is kept as it is. No imports.
 */

/** Where an option stands: in a category, or on one map. */
export type UmcScope = "category" | "map";

/** `flags`: admin flag letters. `time`: a time of day as HHMM. */
export type UmcOptionType = "decimal" | "flags" | "number" | "text" | "time";

export interface UmcOptionInfo {
	help: string;
	key: string;
	label: string;
	scope: UmcScope;
	type: UmcOptionType;
	/**
	 * True: saved and written, but no server reads it now, because the part of
	 * UMC that does (umc-weight, umc-playerlimits) is not in our build.
	 */
	unused: boolean;
}

export const UMC_VALUE_MAX = 255;

const info = (
	scope: UmcScope,
	key: string,
	type: UmcOptionType,
	label: string,
	help: string,
	unused = false
): UmcOptionInfo => ({ help, key, label, scope, type, unused });

const FLAGS_HELP = "Letters of the admin flags. Empty: everyone.";
const TIME_HELP = "Time of day as HHMM, 0 to 2359.";
const COMMAND_HELP = "Server commands, split by ;";

/** In the order an editor shows them. */
export const UMC_OPTIONS: readonly UmcOptionInfo[] = [
	info(
		"category",
		"maps_invote",
		"number",
		"Maps in the vote",
		"How many maps of this category a vote offers. 0: none, only nominations."
	),
	info(
		"category",
		"display-template",
		"text",
		"Name of its maps",
		"How the maps are shown: {MAP} is the map, {NOMINATED} the mark of a nominated one."
	),
	info(
		"category",
		"nominate_group",
		"text",
		"Nominations count for",
		"The category a nominated map takes a place in. Empty: this one."
	),
	info("category", "nominate_flags", "flags", "Who may nominate", FLAGS_HELP),
	info(
		"category",
		"adminmenu_flags",
		"flags",
		"Who sees it in the admin menu",
		FLAGS_HELP
	),
	info(
		"category",
		"command",
		"text",
		"Run at the map start",
		`${COMMAND_HELP}, when a map of this category starts.`
	),
	info(
		"category",
		"pre-command",
		"text",
		"Run before the map",
		`${COMMAND_HELP}, just before the change to a map of this category.`
	),
	info(
		"category",
		"postvote-command",
		"text",
		"Run after the vote",
		`${COMMAND_HELP}, when a map of this category wins the vote.`
	),
	info("category", "default_min_time", "time", "Not before", TIME_HELP),
	info("category", "default_max_time", "time", "Not after", TIME_HELP),
	info(
		"category",
		"group_weight",
		"decimal",
		"Chance of the category",
		"1 is normal, 2 is twice as likely.",
		true
	),
	info(
		"category",
		"default_min_players",
		"number",
		"Fewest players",
		"Its maps are not offered with fewer players.",
		true
	),
	info(
		"category",
		"default_max_players",
		"number",
		"Most players",
		"Its maps are not offered with more players.",
		true
	),
	info(
		"category",
		"default_allow_every",
		"number",
		"Maps in between",
		"How many other maps are played before one of these comes back.",
		true
	),
	info(
		"map",
		"display",
		"text",
		"Shown as",
		"The name players see in the vote. Empty: as the category says."
	),
	info(
		"map",
		"weight",
		"decimal",
		"Chance",
		"1 is normal, 3 is three times as likely to be in the vote."
	),
	info(
		"map",
		"nominate_group",
		"text",
		"Nomination counts for",
		"The category a nomination takes a place in. Empty: as the category says."
	),
	info("map", "nominate_flags", "flags", "Who may nominate it", FLAGS_HELP),
	info(
		"map",
		"adminmenu_flags",
		"flags",
		"Who sees it in the admin menu",
		FLAGS_HELP
	),
	info(
		"map",
		"command",
		"text",
		"Run at the map start",
		`${COMMAND_HELP}, when this map starts.`
	),
	info(
		"map",
		"pre-command",
		"text",
		"Run before the map",
		`${COMMAND_HELP}, just before the change to this map.`
	),
	info(
		"map",
		"postvote-command",
		"text",
		"Run after the vote",
		`${COMMAND_HELP}, when this map wins the vote.`
	),
	info("map", "min_time", "time", "Not before", TIME_HELP),
	info("map", "max_time", "time", "Not after", TIME_HELP),
	info(
		"map",
		"min_players",
		"number",
		"Fewest players",
		"Not offered with fewer players.",
		true
	),
	info(
		"map",
		"max_players",
		"number",
		"Most players",
		"Not offered with more players.",
		true
	),
	info(
		"map",
		"allow_every",
		"number",
		"Maps in between",
		"How many other maps are played before this one comes back.",
		true
	),
];

/** What the table says about an option; undefined when it does not know it. */
export function umcOption(
	scope: UmcScope,
	key: string
): UmcOptionInfo | undefined {
	const name = key.toLowerCase();
	return UMC_OPTIONS.find((row) => row.scope === scope && row.key === name);
}

const KEY_RE = /^[A-Za-z0-9_-]{1,64}$/;
/** Quotes and control characters cannot stand in a value. */
const BAD_VALUE_RE = /["\p{Cc}]/u;
const DECIMAL_RE = /^(?:\d{1,6}(?:\.\d{0,6})?|\.\d{1,6})$/;
const FLAGS_RE = /^[a-z]*$/;
const NUMBER_RE = /^\d{1,4}$/;
const HOUR = 100;

interface TypeRule {
	/** What the value has to be, for staff. */
	hint: string;
	ok: (value: string) => boolean;
}

const TYPE_RULES: Record<UmcOptionType, TypeRule> = {
	decimal: {
		hint: "a number like 1 or 0.5",
		ok: (value) => DECIMAL_RE.test(value),
	},
	flags: {
		hint: "admin flag letters like bz",
		ok: (value) => FLAGS_RE.test(value),
	},
	number: { hint: "a whole number", ok: (value) => NUMBER_RE.test(value) },
	text: { hint: "text", ok: () => true },
	time: {
		hint: "a time like 0930 or 2359",
		ok: (value) =>
			NUMBER_RE.test(value) &&
			Number(value) < 24 * HOUR &&
			Number(value) % HOUR < 60,
	},
};

/** Why an option cannot be saved, in words for staff; null when it can. */
export function umcOptionProblem(
	scope: UmcScope,
	{ key, value }: { key: string; value: string }
): string | null {
	if (!KEY_RE.test(key)) {
		return `"${key}" is not an option name`;
	}
	if (value.length > UMC_VALUE_MAX) {
		return `${key} holds ${UMC_VALUE_MAX} characters at most`;
	}
	if (BAD_VALUE_RE.test(value)) {
		return `${key} cannot have quotes or line breaks`;
	}
	const known = umcOption(scope, key);
	const rule = known && TYPE_RULES[known.type];
	return rule && !rule.ok(value) ? `${key} needs ${rule.hint}` : null;
}

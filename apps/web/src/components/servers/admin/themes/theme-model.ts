// What the map themes pages say about a server's report (titantf/titan#330),
// unit-tested in theme-model.test.ts.
import {
	type ServerThemeFrom,
	type ServerThemeState,
	THEME_AUTO,
	THEME_NONE,
	THEME_RANDOM,
	type ThemeWhere,
	themeTitle,
} from "@hype/contracts/staff-server-themes";

/** Gives a theme or choice its title; the pages also know the presets. */
type TitleOf = (name: string) => string;

type Slots = Pick<ServerThemeState, "always" | "every" | "from" | "now">;

/** Christmas week, until New Year takes over; the servers report both as "date" (titantf/titan#1917). */
const isChristmasWeek = (now: Date): boolean =>
	now.getUTCMonth() === 11 &&
	now.getTime() < Date.UTC(now.getUTCFullYear(), 11, 31, 9);

const CHRISTMAS =
	"Christmas week is on: every server has Twilight and snow until New Year takes over on 31 December";

const WHY: Record<ServerThemeFrom, string> = {
	admin: "An admin chose it for this map, until it ends",
	date: "New Year is on: every server has Twilight until it ends on 1 January",
	every: "Saved for every map on this server",
	item: "A player's Weather Machine, until the map ends",
	map: "Saved for this map, every time it runs",
	nobody: "Nobody chose a theme for this map",
};

/** The saved word behind the theme that is on; "" when staff did not choose it. */
function chosenWord({ always, every, from, now }: Slots): string {
	switch (from) {
		case "admin":
			return now;
		case "map":
			return always;
		case "every":
			return every;
		default:
			return "";
	}
}

/** Why the map looks as it does, in one line. */
export function themeWhy(state: Slots, now = new Date()): string {
	const why =
		state.from === "date" && isChristmasWeek(now) ? CHRISTMAS : WHY[state.from];
	return chosenWord(state) === THEME_RANDOM ? `Picked at random. ${why}` : why;
}

export interface SavedChoice {
	/** Said next to the button that takes it back. */
	hint?: string;
	label: string;
	/** Its theme, or random or the map's own look. */
	theme: string;
	/** Null: it goes by itself and cannot be taken back here. */
	where: ThemeWhere | null;
}

/** Everything chosen for a server, first to last in line. */
export function savedChoices(
	state: Pick<ServerThemeState, "always" | "every" | "next" | "now">
): SavedChoice[] {
	const all: SavedChoice[] = [
		{ label: "This map, until it ends", theme: state.now, where: "now" },
		{ label: "The next map only", theme: state.next, where: null },
		{
			label: "This map, every time it runs",
			theme: state.always,
			where: "always",
		},
		{
			hint: "Taking it back also removes what is saved for single maps.",
			label: "Every map on this server",
			theme: state.every,
			where: "every",
		},
	];
	return all.filter(({ theme }) => theme !== "");
}

/** What to know before a choice is sent; "" = nothing. */
export function choiceNote(
	state: Pick<ServerThemeState, "always" | "from" | "map" | "night">,
	theme: string,
	where: ThemeWhere,
	titleOf: TitleOf = themeTitle,
	now = new Date()
): string {
	if (theme === THEME_NONE && where === "every") {
		return "This removes every theme saved on this server, also the ones for single maps.";
	}
	if (state.from === "date" && isChristmasWeek(now)) {
		return where === "now"
			? ""
			: "Christmas week is on, so every server has Twilight and snow. Your choice is kept and shows after New Year.";
	}
	if (state.from === "date") {
		return "New Year is on, so every server has Twilight. Your choice is kept and shows after it.";
	}
	if (theme === "night" && state.night && where !== "every") {
		return `It is night on ${state.map} already, so little will change.`;
	}
	if (where === "every" && state.always) {
		return `${state.map} has its own saved theme (${titleOf(state.always)}), which counts first there.`;
	}
	return "";
}

const WHERE_TEXT: Record<string, (map: string) => string> = {
	always: (map) => `${map}, every time it runs`,
	every: () => "every map",
	now: (map) => `${map}, until it ends`,
};

const LOG_LINE = /^L \d\d\/\d\d\/\d{4} - /;
const CHAT_TAG = "titan.tf | ";

/** What the command said, without the log lines the game printed with it. */
export function answerText(answer: string): string {
	const said = answer
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line !== "" && !LOG_LINE.test(line))
		.map((line) =>
			line.startsWith(CHAT_TAG) ? line.slice(CHAT_TAG.length) : line
		);
	return said.join(" ") || answer.trim();
}

/** "Night for koth_harvest, until it ends". */
export function askedText(
	asked: { map: string; theme: string; where: string },
	titleOf: TitleOf = themeTitle
): string {
	const where = WHERE_TEXT[asked.where]?.(asked.map) ?? asked.map;
	return asked.theme === THEME_AUTO
		? `Take back the theme for ${where}`
		: `${titleOf(asked.theme)} for ${where}`;
}

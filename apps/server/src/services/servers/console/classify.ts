// What kind of line a console line is (titantf/titan#1748), for the filters
// and the colours of the page. Pure, on a cleaned line.
import type { ConsoleKind } from "@hype/contracts/server-console";

/** `L 12/24/2026 - 10:00:00: `: the feed already has the time. */
const LOG_DATE_RE = /^L \d\d\/\d\d\/\d{4} - \d\d:\d\d:\d\d: ?/;
/** `"name<12><[U:1:3]><Red>" verb …`; a name may hold any character. */
const PLAYER_RE = /^"(?:.*?)<\d+><[^<>]*><[^<>]*>" (?<verb>.*)$/;

const VERBS: readonly [RegExp, ConsoleKind][] = [
	[/^say(?:_team)? /, "chat"],
	[/^(?:killed |committed suicide|triggered "kill assist")/, "kills"],
	[
		/^(?:connected|entered the game|disconnected|joined team|STEAM USERID|changed name)/,
		"joins",
	],
];
const LINES: readonly [RegExp, ConsoleKind][] = [
	[/^(?:rcon from |> )/i, "commands"],
	// Chat from the other servers and the website, in titan-chat's own words. It
	// comes before the plugins, which start with a name in brackets too.
	[/^\[(?:global|broadcast)\] /, "chat"],
	[/^(?:Console: |"Console<0><Console>)/, "chat"],
	[
		/\b(?:error|exception|segmentation fault|failed|unable to|couldn't|could not|can't|crash(?:ed)?)\b/i,
		"errors",
	],
	[/^\[SM\] (?:Blaming|Call stack trace|\s*\[\d+\])/, "errors"],
	[/^\[[^\]\s][^\]]{0,60}\]|\.smx\b|\bplugins?\b/i, "plugins"],
];

const kindIn = (
	table: readonly [RegExp, ConsoleKind][],
	text: string
): ConsoleKind => table.find(([rule]) => rule.test(text))?.[1] ?? "other";

export function classifyConsoleLine(line: string): {
	kind: ConsoleKind;
	text: string;
} {
	const text = line.replace(LOG_DATE_RE, "");
	const verb = PLAYER_RE.exec(text)?.groups?.verb;
	return {
		kind: verb === undefined ? kindIn(LINES, text) : kindIn(VERBS, verb),
		text,
	};
}

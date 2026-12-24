// Cleans one console line of a game server before it is stored or sent
// anywhere (titantf/titan#1748): passwords, keys, tokens and webhook addresses
// are hidden, player addresses masked. Pure. When in doubt it hides: a hidden
// word in a log costs nothing, a leaked key does.
import { isIPv6 } from "node:net";

import {
	CONSOLE_LINE_MAX,
	CONSOLE_LINE_RAW_MAX,
} from "@hype/contracts/server-console";
import { RCON_HIDDEN, redactRconOutput } from "@hype/contracts/staff-rcon";

// biome-ignore lint/suspicious/noControlCharactersInRegex: chat colour and terminal codes are what it removes
const COLOUR_RE = /\u0007[0-9a-f]{6}|\u0008[0-9a-f]{8}|\u001b\[[\d;]*m/gi;
// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what it removes
const CONTROL_RE = /[\u0000-\u0008\u000a-\u001f\u007f-\u009f\u2028\u2029]/g;

/** A line without any of these words skips the slower rules for settings. */
const SECRET_HINT_RE =
	/passw|token|secret|webhook|key|steamaccount|authorization/i;

/**
 * `rcon_password x`, `"sv_password" changed to "x"`, `-authkey x`. A value that
 * is hidden already keeps the full stop after it.
 */
const SETTING_RE =
	/(?<head>(?<![\w.])(?:[+-][\w.]{0,40}?|[\w.]{0,40}_|sm|sv|tv|rcon)(?:passw(?:or)?d|token|secret|webhook|key|steamaccount)\w{0,40}["']?\s+(?:(?:changed|set|now|value|is|was|to|=|:)\s+){0,4})(?:••••(?=\.?(?:\s|$))|"[^"]*"?|\S+)/gi;
const NAMED_RE =
	/(?<head>\b(?:api|auth|access|private|secret)[ -]?key["']?\s*[=:]\s*|\bauthorization\s*[=:]\s*)(?:(?:bearer|basic)\s+)?(?:"[^"]*"?|\S+)/gi;
/** `connect host; password x`, `password "x"`, `"token" "x"`. */
const PASSWORD_RE =
	/(?<head>;\s*password\s+)\S+|(?<quoted>\b(?:password|token|secret)["']?\s+)"[^"]*"?/gi;

/** Rules that need no setting name, in this order. */
const RULES: readonly [RegExp, string][] = [
	[
		/https?:\/\/[\w.-]*discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/[^\s"'<>)]*/gi,
		`[webhook ${RCON_HIDDEN}]`,
	],
	[/(steam:\/\/connect\/[^/\s"]+\/)[^\s"]+/gi, `$1${RCON_HIDDEN}`],
	[/(\b[a-z][a-z\d+.-]{1,15}:\/\/)[^\s/@"]+@/gi, `$1${RCON_HIDDEN}@`],
	[
		/([?&;][\w-]{0,30}(?:token|key|secret|passw\w{0,10}|auth|sig|signature|code)=)[^&\s"'<>]+/gi,
		`$1${RCON_HIDDEN}`,
	],
	[/\b(bearer)\s+[\w.~+/=-]{6,}/gi, `$1 ${RCON_HIDDEN}`],
	// Not a plain word after it: "Basic Commands" is a plugin.
	[
		/\b([Bb]asic|BASIC)\s+(?![A-Z]?[a-z]+(?![\w.~+/=-]))[\w.~+/=-]{6,}/g,
		`$1 ${RCON_HIDDEN}`,
	],
	[/\beyJ[\w-]{4,2000}\.[\w-]{4,2000}(?:\.[\w-]{0,2000})?/g, RCON_HIDDEN],
	[
		/\b(?:gh[opsur]_|github_pat_|(?:sk|rk|pk)_(?:live|test)_|whsec_|xox[abprs]-|AKIA|AIza)[\w-]{8,}/g,
		RCON_HIDDEN,
	],
	// A Discord bot token.
	[/\b[\w-]{23,30}\.[\w-]{6,7}\.[\w-]{27,60}/g, RCON_HIDDEN],
	// `rcon <challenge> "<password>" <command>` in an old bad-rcon line.
	[/(\brcon\s+-?\d+\s+)"[^"]*"/gi, `$1${RCON_HIDDEN}`],
	[/\b[\da-f]{32,}\b/gi, RCON_HIDDEN],
];

/** A long word that mixes capitals, small letters and digits is a key. */
const LONG_WORD_RE = /[\w-]{36,}/g;
const SMALL_RE = /[a-z]/;
const CAPITAL_RE = /[A-Z]/;
const DIGIT_RE = /\d/;
const looksRandom = (word: string) =>
	SMALL_RE.test(word) && CAPITAL_RE.test(word) && DIGIT_RE.test(word);

/** Four or more numbers with dots between. */
const IPV4_RE = /(?<!\d)\d{1,3}(?:\.\d{1,3}){3,}(?!\d)/g;
const VERSION_BEFORE_RE = /(?:\bversion:?\s*"?|\bv)$/i;
/** `  35 "Titan Items" (3.2.1.769) by Titan`, a line of `sm plugins list`. */
const PLUGIN_ROW_RE = /^\s*\d{1,3} (?:<\w+> )?"[^"]*" \($/;
const IPV6_RE = /(?<![\w:])[\da-f]{0,4}(?::[\da-f]{0,4}){2,7}(?![\w:]|\.\d)/gi;

function maskIpv4(ip: string, at: number, line: string): string {
	const [a, b] = ip.split(".");
	const own = a === "127" || ip === "0.0.0.0";
	const version =
		VERSION_BEFORE_RE.test(line.slice(Math.max(0, at - 12), at)) ||
		(line.startsWith(") by ", at + ip.length) &&
			PLUGIN_ROW_RE.test(line.slice(0, at)));
	return own || version ? ip : `${a}.${b}.x.x`;
}

function maskIpv6(ip: string): string {
	if (ip === "::1" || !DIGIT_RE.test(ip) || !isIPv6(ip)) {
		return ip;
	}
	const [a = "", b = ""] = ip.split(":");
	return `${a}:${b}:x:x`;
}

function hideSettings(line: string): string {
	return redactRconOutput(
		line
			.replace(NAMED_RE, `$<head>${RCON_HIDDEN}`)
			.replace(SETTING_RE, `$<head>${RCON_HIDDEN}`)
			.replace(PASSWORD_RE, `$<head>$<quoted>${RCON_HIDDEN}`)
	);
}

/** The line as it may be stored and shown: at most `CONSOLE_LINE_MAX` long. */
export function cleanConsoleLine(raw: string): string {
	let line = raw
		.slice(0, CONSOLE_LINE_RAW_MAX)
		.replace(COLOUR_RE, "")
		.replace(CONTROL_RE, "")
		.trimEnd();
	for (const [rule, instead] of RULES) {
		line = line.replace(rule, instead);
	}
	if (SECRET_HINT_RE.test(line)) {
		line = hideSettings(line);
	}
	line = line
		.replace(LONG_WORD_RE, (word) => (looksRandom(word) ? RCON_HIDDEN : word))
		.replace(IPV4_RE, maskIpv4)
		.replace(IPV6_RE, maskIpv6);
	// Cut last, so half a secret or half an address is never left over.
	return line.length > CONSOLE_LINE_MAX
		? `${line.slice(0, CONSOLE_LINE_MAX - 1).trimEnd()}…`
		: line;
}

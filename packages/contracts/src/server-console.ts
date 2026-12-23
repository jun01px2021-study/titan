// The live console of the game servers (/admin/servers/<server>/console,
// titantf/titan#1748): what a line is, how much is kept, who may do what, and
// which commands the console runs, asks about first, or refuses.
import { heldMapInCommand, heldMapMessage } from "./held-maps";
import {
	isSecretRcon,
	isStopRcon,
	rconSegments,
	rconWarning,
} from "./staff-rcon";

/* ---------------------------------- lines --------------------------------- */

export const CONSOLE_KINDS = [
	"chat",
	"joins",
	"kills",
	"plugins",
	"errors",
	"commands",
	"other",
] as const;
export type ConsoleKind = (typeof CONSOLE_KINDS)[number];

export const CONSOLE_KIND_LABELS: Record<ConsoleKind, string> = {
	chat: "Chat",
	commands: "Commands",
	errors: "Errors",
	joins: "Joins and leaves",
	kills: "Kills",
	other: "Everything else",
	plugins: "Plugins",
};

/** Longest line as a game server sends it, and as it is kept. */
export const CONSOLE_LINE_RAW_MAX = 1000;
export const CONSOLE_LINE_MAX = 400;
/** Kept per server: this many lines, none older than this many days. */
export const CONSOLE_KEEP_LINES = 50_000;
export const CONSOLE_KEEP_DAYS = 3;
/** Servers one page can follow at once. */
export const CONSOLE_SERVERS_MAX = 8;
/** Lines per server when the page opens. */
export const CONSOLE_RECENT_LINES = 500;
export const CONSOLE_SEARCH_MAX = 100;

export interface ConsoleLine {
	/** Who sent the command; left out for lines of the server itself. */
	by?: string;
	kind: ConsoleKind;
	/** Counts up per server, without gaps. */
	seq: number;
	/** When the server printed it (ms since 1970). */
	t: number;
	text: string;
}

/** The new lines of one server since the last read. */
export interface ConsoleFeedPart {
	/** Read on from here. */
	cursor: number;
	/** Lines were passed over (too far behind): start the list again. */
	gap: boolean;
	lines: ConsoleLine[];
	/** When the server last sent anything; null = never. */
	seenAt: string | null;
	serverId: string;
}
export interface ConsoleFeed {
	servers: ConsoleFeedPart[];
}

/** Older lines, oldest first. `before` null = the start of what is kept. */
export interface ConsoleHistory {
	before: number | null;
	lines: ConsoleLine[];
}

/* --------------------------------- servers -------------------------------- */

/** The Discord webhook of a server. Its address never leaves the API. */
export interface ConsoleWebhook {
	/** The last posts failed (deleted webhook, Discord down). */
	failing: boolean;
	kinds: ConsoleKind[];
	set: boolean;
}

export interface ConsoleServer {
	address: string;
	countryId: string;
	id: string;
	label: string;
	map: string;
	name: string;
	online: boolean;
	/** When its console last arrived here; null = its feed is not installed. */
	seenAt: string | null;
	/** Null for staff who can not change it. */
	webhook: ConsoleWebhook | null;
}

/* --------------------------------- access --------------------------------- */

/** What moderators may do here, set by an owner. Admins always read and send. */
export const CONSOLE_MOD_ACCESS = ["none", "read", "send"] as const;
export type ConsoleModAccess = (typeof CONSOLE_MOD_ACCESS)[number];

export interface ConsoleAccess {
	/** `all`: any command that is not refused; `jobs`: the common ones only. */
	commands: "all" | "jobs" | "none";
	mods: ConsoleModAccess;
}

export interface ConsoleServerList {
	access: ConsoleAccess;
	servers: ConsoleServer[];
}

/* -------------------------------- commands -------------------------------- */

export const CONSOLE_COMMAND_MAX = 500;

// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what it refuses
const CONTROL_RE = /[\u0000-\u001f\u007f]/;
/** `alias` gives another command a new name; the rest take the server away. */
const REFUSED_RE = /^(?:alias|connect|crash|disconnect|retry|sv_crash)$/;

/** Why the console does not run this line; null when it may. */
export function consoleCommandProblem(command: string): string | null {
	const line = command.trim();
	if (!line) {
		return "Type a command first.";
	}
	if (line.length > CONSOLE_COMMAND_MAX) {
		return `A command has at most ${CONSOLE_COMMAND_MAX} characters.`;
	}
	if (CONTROL_RE.test(line)) {
		return "A command is one line.";
	}
	if (isSecretRcon(line)) {
		return "This command reads or sets a secret. Change secrets on the machine itself.";
	}
	if (isStopRcon(line)) {
		return "The console does not stop a server. Use Server machines for that.";
	}
	if (rconSegments(line).some((part) => REFUSED_RE.test(part.name))) {
		return "This command is not allowed here.";
	}
	const held = heldMapInCommand(line);
	return held ? heldMapMessage(held) : null;
}

/** Why the line asks "are you sure?" before it runs; null when it just runs. */
export const consoleCommandWarning = (command: string): string | null =>
	rconWarning(command);

/** A map, plugin or config name; never a way up the folders. */
const NAME = "(?!.*\\.\\.)[\\w./-]{1,96}";
/** The jobs of a moderator who may send: talk, kick one player, maps, plugins, configs, look. */
const JOB_RES: readonly RegExp[] = [
	/^(?:say|sm_say) [^;]+$/i,
	/^sm_kick +(?!"?\s*@| )[^;]+$/i,
	new RegExp(`^(?:changelevel|sm_map) ${NAME}$`, "i"),
	new RegExp(`^sm plugins (?:reload|info) ${NAME}$`, "i"),
	/^sm plugins list$/i,
	new RegExp(`^sm_execcfg ${NAME}$`, "i"),
	/^(?:status|stats|sm_who|sm version|meta list|meta version)$/i,
];

/** The kinds and words a view shows. */
export interface ConsoleFilter {
	/** Empty = every kind. */
	kinds: readonly ConsoleKind[];
	q: string;
}

/** Whether a line passes the filter; the page, the API and Discord use this one. */
export const consoleLineMatches = (
	line: Pick<ConsoleLine, "by" | "kind" | "text">,
	{ kinds, q }: ConsoleFilter
): boolean =>
	(kinds.length === 0 || kinds.includes(line.kind)) &&
	(q === "" ||
		`${line.by ?? ""} ${line.text}`.toLowerCase().includes(q.toLowerCase()));

/** Whether the line is one of the common jobs. */
export const isConsoleJob = (command: string): boolean =>
	JOB_RES.some((job) => job.test(command.trim()));

/**
 * The common jobs as buttons: each puts its start in the command box, which
 * then suggests the maps, plugins and players of the server.
 */
export const CONSOLE_JOBS = [
	{ hint: "Type the message.", label: "Say in chat", start: "sm_say " },
	{
		hint: "Pick the player, then type a reason.",
		label: "Kick",
		start: "sm_kick ",
	},
	{ hint: "Pick the map.", label: "Change map", start: "changelevel " },
	{
		hint: "Type the plugin's name.",
		label: "Reload plugin",
		start: "sm plugins reload ",
	},
	{
		hint: "Type the config's name, like titan/event.cfg.",
		label: "Run config",
		start: "sm_execcfg ",
	},
] as const;

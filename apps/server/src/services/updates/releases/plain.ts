// The day's release notes in words for players (#1962). The notes of a plugin
// release are the subjects of its commits: most are work inside the project
// (tests, builds, staff pages). Only what a player can see or do stays, without
// the marks of the project, sorted in new things and fixes. When in doubt a
// line is left out: the full notes are one link away.
import { escapeMarkdown } from "../bbcode/markdown";

export interface ReleaseNote {
	body: string;
	tag: string;
}

export interface PlainNotes {
	added: string[];
	fixed: string[];
	launcher: string[];
	/** Lines about players that did not fit. */
	more: number;
}

export const MAX_NEW = 8;
export const MAX_FIXED = 6;
export const MAX_LAUNCHER = 5;
/** So one busy subject does not fill the list. */
const MAX_PER_TOPIC = 2;
const LINE_MIN = 15;
const LINE_MAX = 120;

const PLUGIN_TAG_RE = /^plugins-v\d/;
const LAUNCHER_TAG_RE = /^desktop-v\d/;
const BULLET_RE = /^[-*]\s+(.+)$/;
const HASH_RE = /\s*\((?:[0-9a-f]{7,40}(?:,\s*)?)+\)\s*$/;
const REFS_RE =
	/\s*\(?\b(?:refs?|see|part of)\s+#\d+(?:,\s*#\d+)*\)?|\s*\(#\d+\)/gi;
const PREFIX_RE = /^([a-z]+)(?:\(([^)]*)\))?!?:\s+/;
const REVERT_RE = /^revert\b[\s:"“]*(.*?)["”]?$/i;
const END_DOT_RE = /\.$/;
const LAUNCHER_WORD_RE = /^(?:\w+\([^)]*\):\s+)?launcher\b/i;

/** Kinds of work whose subject says what changed for players. */
const KINDS = new Set(["feat", "fix"]);

/** What the scopes of a commit are called on the site. */
const TOPICS: Record<string, string> = {
	arcade: "Arcade",
	avatar: "Profile",
	casino: "Casino",
	challenges: "Contracts",
	chat: "Chat",
	cosmetics: "Cosmetics",
	events: "Events",
	flair: "Profile",
	forum: "Forum",
	guilds: "Guilds",
	inventory: "Inventory",
	items: "Items",
	legends: "Legends",
	loadout: "Loadout",
	market: "Market",
	mvm: "MvM",
	pets: "Pets",
	profile: "Profile",
	servers: "Servers",
	shop: "Shop",
	trade: "Trading",
	wardrobe: "Loadout",
	x10: "x10",
	x1000: "x1000",
};
/** Scopes that say nothing to a player, but whose lines may. */
const SILENT_SCOPES = new Set(["", "game", "in-game", "site", "ui", "web"]);

/** Work inside the project, staff pages, things not switched on. */
const INSIDE_RE = new RegExp(
	[
		"\\b(?:tests?|testing|tested|proof|shots?|screenshots?|snapshots?|fixtures?|mocks?|walks?)\\b",
		"\\b(?:type ?checks?|compiles?|compiler|builds?|lint|ci|e2e|workflows?|commits?|releases?|deploys?|runners?)\\b",
		"\\b(?:apis?|openapi|routes?|endpoints?|schema|databases?|mongo|migrations?|backfill|payload|json|cache|queue|webhooks?|tokens?|env)\\b",
		"\\b(?:code|files?|modules?|plugins?|cvars?|configs?|scripts?|helpers?|zod|hydration|bundle|imports?|contracts package|log lines?|logs?|warnings?)\\b",
		"\\b(?:docs?|documented|docblock|readme|help center|catalogue|catalog|generated|regenerated)\\b",
		"\\b(?:admins?|staff|root|moderat\\w+|moderators?|owner|sponsors?|terms|policy|azure|github|steam bot)\\b",
		"\\b(?:bans?|banned|official servers?|network|share cards?|previews?|thumbnails?)\\b",
		"\\b(?:off (?:until|by default)|until the|not live|switched off|behind a|waits? for the)\\b",
		"\\btitan-\\w+|\\b\\w+_\\w+|\\.(?:tsx?|sp|smx|mdx?|py|sh|ya?ml|cfg)\\b|[`{}<>]|#\\d+|--\\w",
	].join("|"),
	"i"
);
/** A hole that was closed is not something to point at. */
const HOLE_RE =
	/\b(?:exploit\w*|vulnerab\w*|security|secrets?|leak\w*|password\w*|bypass\w*|cheat\w*|abuse\w*|dupes?|duplicat\w*|twice|steal\w*|spoof\w*|inject\w*|xss|csrf|permissions?|private (?:data|address\w*)|ip address\w*)\b/i;
/** A subject without a kind that reads like a repair. */
const REPAIR_RE =
	/\b(?:fix(?:e[sd])?|again|any ?more|no longer|instead of|correct(?:ly)?|broken|crash\w*|wrong|missing)\b/i;

/** What a player can do comes before how something looks. */
const ABOUT_YOU_RE = /\byour?\b|(?:^|\s)![a-z]/i;
const SENTENCE_RE = /^(.+?[a-z)"])\.\s/;

interface Line {
	fix: boolean;
	text: string;
	topic: string;
}

const bullets = (body: string): string[] =>
	body
		.split("\n")
		.map((line) => BULLET_RE.exec(line.trim())?.[1]?.trim() ?? "")
		.filter(Boolean);

const clean = (line: string): string =>
	line.replace(HASH_RE, "").replace(REFS_RE, "").replace(END_DOT_RE, "").trim();

const capital = (text: string): string =>
	text.charAt(0).toUpperCase() + text.slice(1);

/** The commit's own mark and scope, taken off its subject. */
function readSubject(subject: string): Line | null {
	const prefix = PREFIX_RE.exec(subject);
	if (!prefix) {
		const topic = subject.includes(": ") ? (subject.split(": ")[0] ?? "") : "";
		return { fix: REPAIR_RE.test(subject), text: capital(subject), topic };
	}
	const kind = prefix[1] ?? "";
	const scope = (prefix[2] ?? "").toLowerCase();
	const topic = Object.hasOwn(TOPICS, scope) ? TOPICS[scope] : undefined;
	if (!(KINDS.has(kind) && (topic || SILENT_SCOPES.has(scope)))) {
		return null;
	}
	const rest = subject.slice(prefix[0].length);
	return {
		fix: kind === "fix",
		text: topic ? `${topic}: ${rest}` : capital(rest),
		topic: topic ?? "",
	};
}

/** The line for players, or null when it is not about them. */
export function playerLine(raw: string): Line | null {
	const subject = clean(raw);
	if (INSIDE_RE.test(subject) || HOLE_RE.test(subject)) {
		return null;
	}
	const line = readSubject(subject);
	// The launcher says what is new in its own releases, once players have it.
	if (!line || line.text.toLowerCase().startsWith("launcher")) {
		return null;
	}
	const fits = line.text.length >= LINE_MIN && line.text.length <= LINE_MAX;
	return fits ? line : null;
}

const rank = (line: Line): number =>
	(ABOUT_YOU_RE.test(line.text) ? 1 : 0) + (line.topic ? 1 : 0);

/** The launcher's notes are written for players: their first sentence. */
const launcherLine = (raw: string): string => {
	const line = clean(raw);
	return SENTENCE_RE.exec(line)?.[1] ?? line;
};

/** The best `max` lines, at most a few per topic while others wait. */
function pick(lines: readonly Line[], max: number): string[] {
	const perTopic = new Map<string, number>();
	const first: Line[] = [];
	const later: Line[] = [];
	for (const line of lines.toSorted((a, b) => rank(b) - rank(a))) {
		const seen = perTopic.get(line.topic) ?? 0;
		perTopic.set(line.topic, seen + 1);
		(line.topic && seen >= MAX_PER_TOPIC ? later : first).push(line);
	}
	return [...first, ...later].slice(0, max).map((line) => line.text);
}

const bodies = (releases: readonly ReleaseNote[], tag: RegExp): string[] =>
	releases.filter((r) => tag.test(r.tag)).flatMap((r) => bullets(r.body));

/** The subjects of the day's commits, each once, without what was undone. */
function subjectsOf(releases: readonly ReleaseNote[]): string[] {
	const subjects = [...new Set(bodies(releases, PLUGIN_TAG_RE).map(clean))];
	const undone = new Set(
		subjects.flatMap((s) => REVERT_RE.exec(s)?.[1]?.trim() ?? [])
	);
	return subjects.filter((s) => !(undone.has(s) || REVERT_RE.test(s)));
}

/** A line an AI writes the day's text from (./ai.ts). */
export interface SourceLine {
	fix: boolean;
	/** From the launcher's own notes, which are written for players. */
	launcher: boolean;
	text: string;
}

/**
 * Whether a text says something that is not for players: about a closed hole,
 * or (not in the launcher's own notes) about work inside the project.
 */
export const notForPlayers = (text: string, launcher: boolean): boolean =>
	HOLE_RE.test(text) || (!launcher && INSIDE_RE.test(text));

/** A commit for the AI: looser than `playerLine`, which has to pick by itself. */
function sourceLine(subject: string): SourceLine | null {
	const kind = PREFIX_RE.exec(subject)?.[1];
	if (
		notForPlayers(subject, false) ||
		LAUNCHER_WORD_RE.test(subject) ||
		(kind && !KINDS.has(kind))
	) {
		return null;
	}
	const fix = kind ? kind === "fix" : REPAIR_RE.test(subject);
	return { fix, launcher: false, text: subject };
}

/** Every line of the day an AI may read, newest first. */
export function sourceLines(releases: readonly ReleaseNote[]): SourceLine[] {
	const own = [...new Set(bodies(releases, LAUNCHER_TAG_RE).map(clean))]
		.filter((line) => !notForPlayers(line, true))
		.map((text) => ({ fix: REPAIR_RE.test(text), launcher: true, text }));
	return [...own, ...subjectsOf(releases).flatMap((s) => sourceLine(s) ?? [])];
}

/** What the releases of one day (newest first) brought players. */
export function plainNotes(releases: readonly ReleaseNote[]): PlainNotes {
	const lines = subjectsOf(releases).flatMap((s) => playerLine(s) ?? []);
	const news = lines.filter((line) => !line.fix);
	const fixes = lines.filter((line) => line.fix);
	const added = pick(news, MAX_NEW);
	const fixed = pick(fixes, MAX_FIXED);
	const own = [
		...new Set(bodies(releases, LAUNCHER_TAG_RE).map(launcherLine)),
	].filter((line) => line.length <= LINE_MAX && !HOLE_RE.test(line));
	const launcher = own.slice(0, MAX_LAUNCHER);
	return {
		added,
		fixed,
		launcher,
		more:
			lines.length - added.length - fixed.length + own.length - launcher.length,
	};
}

const section = (title: string, lines: readonly string[]): string[] =>
	lines.length > 0
		? [
				`## ${title}`,
				lines.map((line) => `- ${escapeMarkdown(line)}`).join("\n"),
			]
		: [];

/** The text of the day's update. */
export function plainBody(notes: PlainNotes): string {
	const { added, fixed, launcher, more } = notes;
	return [
		...section("New", added),
		...section("Fixed", fixed),
		...section("Titan Launcher", launcher),
		...(more > 0 ? [`And ${more} smaller changes.`] : []),
	].join("\n\n");
}

const SUMMARY_LINES = 2;

/** One line for the game, the launcher and the list. */
export function plainSummary(notes: PlainNotes): string {
	const all = [...notes.added, ...notes.launcher, ...notes.fixed];
	const head = all.slice(0, SUMMARY_LINES);
	const rest = all.length - head.length + notes.more;
	return [
		...head.map((line) => `${line}.`),
		...(rest > 0 ? [`And ${rest} more.`] : []),
	].join(" ");
}

// The LAW codes titan plugins send, read from the plugin source: a goal with
// any other code never goes up in game. Used by the checks of the challenge
// packs, the job pool and the ended themes.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const SCRIPTING = join(
	import.meta.dir,
	"../../game/tf/addons/sourcemod/scripting"
);
const DEFINE = /^#define (?<name>LAW_[A-Z0-9_]+) "(?<value>[a-z0-9_]+)"/gmu;
const COMMENT = /\/\*[\s\S]*?\*\/|\/\/.*/gu;
const CONSTANT = /\bLAW_[A-Z0-9_]+\b/gu;
/**
 * Any call that sends progress: Law_Fire, Law_FireAll, Law_Progress, or a
 * plugin's own wrapper of Law_Progress. Also a `laws` table, which a plugin
 * picks its code from (titan-seasonal/boss.sp).
 */
const SENDING_CALL =
	/\b(?:Law_(?:Fire|FireAll|Progress)|(?:Bounty|Legends|Seasonal)_Law|Cons_LawProgress)\([^;]*|\blaws\[\]\[\] = [^;]*/gu;

/** Plugin source without its comments: a code named in a comment is not sent. */
export const source = (path: string) =>
	readFileSync(join(SCRIPTING, path), "utf8").replace(COMMENT, "");

/** `LAW_*` constant -> the code it sends. */
export const codes = new Map(
	[...source("include/titan/law/codes.inc").matchAll(DEFINE)].map((m) => [
		m[1],
		m[2],
	])
);

/** The plugins of titan, without their comments. */
const PLUGINS = readdirSync(SCRIPTING, { recursive: true })
	.map((file) => String(file).replaceAll("\\", "/"))
	.filter((file) => file.startsWith("titan-") && file.endsWith(".sp"))
	.map((file) => ({ file, text: source(file) }));

/** The codes titan plugins send. titan-law also picks some into a variable first. */
export const sent = new Set(
	PLUGINS.flatMap(({ file, text }) => {
		const sending = file.startsWith("titan-law/")
			? text
			: (text.match(SENDING_CALL) ?? []).join("\n");
		return sending.match(CONSTANT) ?? [];
	}).map((constant) => codes.get(constant))
);

/** Sent with 0 for the other player, or for a whole team at once. */
const ALONE =
	/\bLaw_(?:Fire|Progress)\([^;]*?, 0, (?<name>LAW_[A-Z0-9_]+)|\bLaw_FireAll\((?<all>LAW_[A-Z0-9_]+)/gu;
const WITH_ANOTHER =
	/\bLaw_(?:Fire|Progress)\([^;]*?, (?!0,)[^,;]+, (?<name>LAW_[A-Z0-9_]+)/gu;
const sentBy = (call: RegExp): string[] =>
	PLUGINS.flatMap(({ text }) => [...text.matchAll(call)]).flatMap(
		(m) => codes.get(m.groups?.name ?? m.groups?.all ?? "") ?? []
	);
const withAnother = new Set(sentBy(WITH_ANOTHER));

/** The codes that never have another player: a rule on one never counts. */
export const alone = new Set(
	sentBy(ALONE).filter((code) => !withAnother.has(code))
);

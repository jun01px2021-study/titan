// The chat, console and staff commands the plugins register, read from source.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { resolveNames } from "./docs-gen-names";
import { lineOf, pluginSources, readArgs, SP_EXT_RE } from "./docs-gen-source";
import { listedPlugins, ROOT } from "./plugin-deps";

/* -------------------------------- commands -------------------------------- */

export interface Command {
	/** Single-letter SourceMod admin flags (`z` = root); null = everyone. */
	admin: string | null;
	callback: string;
	help: string;
	/** Registered names, the primary first. */
	names: string[];
	plugin: string;
	/** `file:line` of the first registration. */
	source: string;
}

export const ADMIN_FLAGS: Record<string, string> = {
	ADMFLAG_RESERVATION: "a",
	ADMFLAG_GENERIC: "b",
	ADMFLAG_KICK: "c",
	ADMFLAG_BAN: "d",
	ADMFLAG_UNBAN: "e",
	ADMFLAG_SLAY: "f",
	ADMFLAG_CHANGEMAP: "g",
	ADMFLAG_CONVARS: "h",
	ADMFLAG_CONFIG: "i",
	ADMFLAG_CHAT: "j",
	ADMFLAG_VOTE: "k",
	ADMFLAG_PASSWORD: "l",
	ADMFLAG_RCON: "m",
	ADMFLAG_CHEATS: "n",
	ADMFLAG_CUSTOM1: "o",
	ADMFLAG_CUSTOM2: "p",
	ADMFLAG_CUSTOM3: "q",
	ADMFLAG_CUSTOM4: "r",
	ADMFLAG_CUSTOM5: "s",
	ADMFLAG_CUSTOM6: "t",
	ADMFLAG_ROOT: "z",
};

function adminFlags(expr: string, where: string): string {
	const letters = expr.split("|").map((part) => {
		const letter = ADMIN_FLAGS[part.trim()];
		if (!letter) {
			throw new Error(`${where}: unknown admin flag expression "${expr}"`);
		}
		return letter;
	});
	return letters.join("");
}

const REG_RE = /\b(?<fn>RegConsoleCmd|RegAdminCmd)\s*\(/gu;
const CALLBACK_PREFIX_RE = /^Command_/u;
const SM_PREFIX_RE = /^sm_/u;

function primaryFirst(names: string[], callback: string): string[] {
	const wanted = callback.replace(CALLBACK_PREFIX_RE, "").toLowerCase();
	const unique = [...new Set(names)];
	const primary = unique.find((n) => n.replace(SM_PREFIX_RE, "") === wanted);
	return primary ? [primary, ...unique.filter((n) => n !== primary)] : unique;
}

export function pluginCommands(pluginSource: string): Command[] {
	const plugin = pluginSource.replace(SP_EXT_RE, "");
	const byKey = new Map<string, Command>();
	for (const file of pluginSources(pluginSource)) {
		for (const call of file.code.matchAll(REG_RE)) {
			const index = (call.index ?? 0) + call[0].length;
			const where = `${file.rel}:${lineOf(file.code, index)}`;
			const { args } = readArgs(file.code, index);
			const admin = call[1] === "RegAdminCmd";
			const [nameArg = "", callback = ""] = args;
			const helpArg = admin ? args[3] : args[2];
			const flags = admin ? adminFlags(args[2] ?? "", where) : null;
			for (const reg of resolveNames(file, nameArg, helpArg, where)) {
				const key = [callback, reg.help, flags, reg.subkey].join("\u0000");
				const existing = byKey.get(key);
				if (existing) {
					existing.names.push(...reg.names);
				} else {
					byKey.set(key, {
						admin: flags,
						callback,
						help: reg.help,
						names: [...reg.names],
						plugin,
						source: where,
					});
				}
			}
		}
	}
	return [...byKey.values()].map((c) => ({
		...c,
		names: primaryFirst(c.names, c.callback),
	}));
}

export function allCommands(): Command[] {
	return listedPlugins().flatMap(pluginCommands);
}

const ARG_RE = /<[^<>]+>|\[[^[\]]+\]/gu;

/** `<required>` / `[optional]` arguments quoted in the help text. */
export function commandArgs(help: string): string[] {
	return help.match(ARG_RE) ?? [];
}

/**
 * Names registered by more than one command (case-insensitive, like the
 * engine). SourceMod runs every hook of a shared command, so both handlers
 * fire and the player sees whichever menu drew last.
 */
export function sharedNames(commands: Command[]): Map<string, Command[]> {
	const byName = new Map<string, Command[]>();
	for (const c of commands) {
		for (const n of new Set(c.names.map((name) => name.toLowerCase()))) {
			byName.set(n, [...(byName.get(n) ?? []), c]);
		}
	}
	return new Map([...byName].filter(([, cs]) => cs.length > 1));
}

/** Intentional overlaps (`command:<name>`) of game/collisions.allow.json. */
function allowedCommandOverlaps(): Set<string> {
	const { allow } = JSON.parse(
		readFileSync(join(ROOT, "game/collisions.allow.json"), "utf8")
	) as { allow: Record<string, string> };
	return new Set(
		Object.keys(allow)
			.filter((k) => k.startsWith("command:"))
			.map((k) => k.slice("command:".length).toLowerCase())
	);
}

/** Throws when two commands share a name that is not allowlisted. */
export function assertOneOwnerPerName(
	commands: Command[],
	allowed: Set<string> = allowedCommandOverlaps()
): void {
	const shared = [...sharedNames(commands)].filter(([n]) => !allowed.has(n));
	if (shared.length > 0) {
		throw new Error(
			`command names registered by more than one handler (give each one owner, or allowlist it in game/collisions.allow.json): ${shared
				.map(([n, cs]) => `${n} (${cs.map((c) => c.source).join(", ")})`)
				.join("; ")}`
		);
	}
}

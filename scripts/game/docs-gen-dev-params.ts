/**
 * The parameters of a command, read from the plugin code (titantf/titan#1258,
 * developer command reference). docs-gen.ts finds each registration; this
 * file reads the callback it names:
 *
 *   - the `<required>` / `[optional]` arguments of the help text,
 *   - the `Usage: …` strings the callback (or a plugin function it calls)
 *     prints, when they name this command,
 *   - every `GetCmdArg*` call of the callback and of the plugin functions it
 *     calls (two levels deep): the argument position and the variable that
 *     receives it.
 *
 * Nothing is guessed: a callback that reads no argument has no parameters,
 * and one whose body is not in the plugin's sources says so.
 */
import { commandArgs, pluginSources, readArgs } from "./docs-gen";

/** One `GetCmdArg*` call. */
export interface ArgRead {
	/** Variable that receives the value ("" when it is not a plain variable). */
	name: string;
	/** Argument number as written (`1`, `i`); "all" for GetCmdArgString. */
	position: string;
	/** The plugin function the read is in, "" for the callback itself. */
	via: string;
}

export interface CommandParams {
	/** False when the callback's body is not in the plugin's sources. */
	found: boolean;
	/** `<x>` / `[x]` tokens of the help text. */
	helpArgs: string[];
	reads: ArgRead[];
	/** Text after `Usage:` of the messages that name this command. */
	usages: string[];
}

interface FunctionBody {
	body: string;
}

const FUNCTION_RE =
	/^[ \t]*(?:(?:public|static|stock)\s+)*(?:[\w:]+\s+)?(?<name>\w+)\s*\([^()]*\)\s*\{/gmu;
const KEYWORDS = new Set([
	"catch",
	"else",
	"for",
	"if",
	"return",
	"sizeof",
	"switch",
	"view_as",
	"while",
]);
const CALL_RE = /\b(?<name>\w+)\s*\(/gu;
const READ_RE =
	/\b(?<fn>GetCmdArg|GetCmdArgString|GetCmdArgInt|GetCmdArgFloat|GetCmdArgIntEx)\s*\(/gu;
const LHS_RE = /(?<lhs>\w+)\s*=\s*$/u;
const IDENT_RE = /^(?<id>\w+)/u;
const RAW_LITERAL_RE = /"(?<body>(?:[^"\\]|\\.)*)"/gu;
const COLOR_RE = /\\x07[0-9a-f]{6}|\\x08[0-9a-f]{8}|\\x[0-9a-f]{2}|\{\w+\}/giu;
const ESCAPE_RE = /\\(?<char>.)/gu;
const USAGE_RE = /usage:\s*(?<text>.+)$/iu;
const PERCENT_RE = /%%/gu;
const TRAILING_RE = /[\s.]+$/u;
const COMMAND_PREFIX_RE = /^[!/]|^sm_/u;
const ARG_TOKEN_RE = /^[<[]/u;
/** Plugin functions followed from the callback (callback = level 0). */
const MAX_DEPTH = 2;

/** Body of the `{` block that opens at `open` (strings and chars skipped). */
function blockAt(code: string, open: number): string {
	let depth = 0;
	let i = open;
	while (i < code.length) {
		const c = code[i];
		if (c === '"' || c === "'") {
			let j = i + 1;
			while (j < code.length && code[j] !== c && code[j] !== "\n") {
				j += code[j] === "\\" ? 2 : 1;
			}
			i = j + 1;
			continue;
		}
		if (c === "{") {
			depth += 1;
		} else if (c === "}") {
			depth -= 1;
			if (depth === 0) {
				return code.slice(open + 1, i);
			}
		}
		i += 1;
	}
	return code.slice(open + 1);
}

const functionIndex = new Map<string, Map<string, FunctionBody>>();

/** Every function defined in the plugin's own sources, by name. */
function functionsOf(plugin: string): Map<string, FunctionBody> {
	const cached = functionIndex.get(plugin);
	if (cached) {
		return cached;
	}
	const index = new Map<string, FunctionBody>();
	for (const file of pluginSources(`${plugin}.sp`)) {
		for (const m of file.code.matchAll(FUNCTION_RE)) {
			const name = m.groups?.name ?? "";
			if (KEYWORDS.has(name) || index.has(name)) {
				continue;
			}
			const open = (m.index ?? 0) + m[0].length - 1;
			index.set(name, { body: blockAt(file.code, open) });
		}
	}
	functionIndex.set(plugin, index);
	return index;
}

const identifier = (expr: string | undefined) =>
	IDENT_RE.exec((expr ?? "").trim())?.groups?.id ?? "";

/** The `GetCmdArg*` calls of one function body. */
function readsIn(body: string, via: string): ArgRead[] {
	const reads: ArgRead[] = [];
	for (const call of body.matchAll(READ_RE)) {
		const at = (call.index ?? 0) + call[0].length;
		const { args } = readArgs(body, at);
		const fn = call.groups?.fn ?? "";
		const [first = "", second] = args;
		if (first.trim() === "0") {
			// Argument 0 is the command name, not a parameter.
			continue;
		}
		if (fn === "GetCmdArgString") {
			reads.push({ name: identifier(first), position: "all", via });
		} else if (fn === "GetCmdArg" || fn === "GetCmdArgIntEx") {
			reads.push({ name: identifier(second), position: first.trim(), via });
		} else {
			const start = call.index ?? 0;
			const before = body.slice(Math.max(0, start - 80), start);
			const lhs = LHS_RE.exec(before)?.groups?.lhs ?? "";
			reads.push({ name: lhs, position: first.trim(), via });
		}
	}
	return reads;
}

/** Message text of a string literal: colour codes and escapes removed. */
const messageText = (raw: string) =>
	raw
		.replace(COLOR_RE, "")
		.replace(ESCAPE_RE, "$<char>")
		.replace(PERCENT_RE, "%");

const bareName = (name: string) =>
	name.replace(COMMAND_PREFIX_RE, "").toLowerCase();

/** `Usage:` texts of a body that name one of `names` (or start with an argument). */
function usagesIn(body: string, names: string[]): string[] {
	const own = new Set(names.map(bareName));
	const out: string[] = [];
	for (const m of body.matchAll(RAW_LITERAL_RE)) {
		const text = messageText(m.groups?.body ?? "");
		const usage = USAGE_RE.exec(text)?.groups?.text ?? "";
		const line = usage.replace(TRAILING_RE, "");
		if (!line) {
			continue;
		}
		const [head = ""] = line.split(" ");
		if (ARG_TOKEN_RE.test(head) || own.has(bareName(head))) {
			out.push(line);
		}
	}
	return out;
}

/** Plugin functions called from `body`, other than those already seen. */
function callees(
	body: string,
	index: Map<string, FunctionBody>,
	seen: Set<string>
): string[] {
	const out: string[] = [];
	for (const m of body.matchAll(CALL_RE)) {
		const name = m.groups?.name ?? "";
		if (index.has(name) && !seen.has(name)) {
			seen.add(name);
			out.push(name);
		}
	}
	return out;
}

const readKey = (r: ArgRead) => `${r.position}\u0000${r.name}`;

/** Parameters of one command, read from its callback and the help text. */
export function commandParams(c: {
	callback: string;
	help: string;
	names: string[];
	plugin: string;
}): CommandParams {
	const index = functionsOf(c.plugin);
	const helpArgs = commandArgs(c.help);
	const callback = index.get(c.callback.trim());
	if (!callback) {
		return { found: false, helpArgs, reads: [], usages: [] };
	}
	const seen = new Set([c.callback.trim()]);
	const reads = new Map<string, ArgRead>();
	const usages = new Set<string>();
	let level: [string, string][] = [["", callback.body]];
	for (let depth = 0; depth <= MAX_DEPTH && level.length > 0; depth += 1) {
		const next: [string, string][] = [];
		for (const [via, body] of level) {
			for (const read of readsIn(body, via)) {
				if (!reads.has(readKey(read))) {
					reads.set(readKey(read), read);
				}
			}
			for (const usage of usagesIn(body, c.names)) {
				usages.add(usage);
			}
			for (const name of callees(body, index, seen)) {
				next.push([name, index.get(name)?.body ?? ""]);
			}
		}
		level = next;
	}
	return {
		found: true,
		helpArgs,
		reads: [...reads.values()],
		usages: [...usages],
	};
}

/** The documented argument tokens: the help text's, else the first usage's. */
export function documentedArgs(p: CommandParams): string[] {
	if (p.helpArgs.length > 0) {
		return p.helpArgs;
	}
	const [usage] = p.usages;
	return usage ? commandArgs(usage) : [];
}

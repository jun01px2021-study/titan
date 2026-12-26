/**
 * Reads the phrases our SourceMod plugins print (`%t`, `%T`): titantf/titan#2055,
 * docs/game/TRANSLATIONS.md. A phrase that is missing or gets other values stops
 * the command that prints it, and the compiler does not see it:
 * plugin-phrases.test.ts checks every one. The files are read by phrase-files.ts.
 *
 * A function passes a phrase on in a parameter with the name `phrase`; its
 * callers then give the name. Any other variable as a phrase is a problem.
 */
import type { Phrases } from "./phrase-files";

/** Start and end in a source text. */
type Range = [start: number, end: number];

interface Call {
	args: Range[];
	at: number;
	name: string;
	source: Source;
}

interface Source {
	/** The parameters of each function, with where the function starts and ends. */
	functions: { name: string; params: string[]; range: Range }[];
	label: string;
	/** `text` with comments and the inside of strings blanked, as long as before. */
	masked: string;
	text: string;
}

/** A function that prints its parameter `phrase`: where it is, and the values it adds. */
interface Wrapper {
	index: number;
	values: number;
}

const TOKEN =
	/\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\[\s\S]|[^"\\])*"|'(?:\\.|[^'\\])+'/gu;
const NOT_NEWLINE = /[^\n]/gu;
const FUNCTION =
	/^(?:\w+[ \t]+)*[\w:]+(?:\[\])?[ \t]+(?<name>\w+)\((?<params>[^)]*)\)\s*\{/gmu;
const PARAMETER = /(?<name>\w+)(?:\[[^\]]*\])*\s*(?:=.*)?$/u;
const CALL = /\b(?<name>[A-Za-z_]\w*)\s*\(/gu;
const DEFINE = /^[ \t]*#define[ \t]+(?<name>\w+)[ \t]+(?<value>.+)$/gmu;
const SPEC = /%(?:%|[-0]*\d*(?:\.\d+)?(?<kind>[A-Za-z]))/gu;
const LOADS = /\bLoadTranslations\("(?<name>[^"]+)"\)/gu;
const OPEN = "([{";
const CLOSE = ")]}";

function mask(text: string): string {
	return text.replace(TOKEN, (part) =>
		part.startsWith('"')
			? `"${"_".repeat(part.length - 2)}"`
			: part.replace(NOT_NEWLINE, (char) => " ".repeat(char.length))
	);
}

function trim(text: string, [start, end]: Range): Range {
	const part = text.slice(start, end);
	const from = start + (part.length - part.trimStart().length);
	return [from, from + part.trim().length];
}

/** The parts between `separator` outside every bracket, until `end` or the bracket that closes. */
function split(
	masked: string,
	start: number,
	separator: string,
	end = masked.length
): Range[] {
	const parts: Range[] = [];
	let depth = 0;
	let from = start;
	let at = start;
	while (at < end) {
		const char = masked[at] as string;
		if (OPEN.includes(char)) {
			depth += 1;
		} else if (CLOSE.includes(char)) {
			depth -= 1;
			if (depth < 0) {
				break;
			}
		} else if (depth === 0 && masked.startsWith(separator, at)) {
			parts.push(trim(masked, [from, at]));
			from = at + separator.length;
			at = from - 1;
		}
		at += 1;
	}
	parts.push(trim(masked, [from, at]));
	return parts;
}

function readSource(label: string, text: string): Source {
	const masked = mask(text);
	const functions: Source["functions"] = [];
	for (const match of masked.matchAll(FUNCTION)) {
		const end = masked.indexOf("\n}", match.index);
		functions.push({
			name: match.groups?.name ?? "",
			params: (match.groups?.params ?? "")
				.split(",")
				.map((param) => PARAMETER.exec(param.trim())?.groups?.name ?? ""),
			range: [match.index, end === -1 ? masked.length : end],
		});
	}
	return { functions, label, masked, text };
}

function readCalls(source: Source): Call[] {
	const calls: Call[] = [];
	for (const match of source.masked.matchAll(CALL)) {
		const name = match.groups?.name ?? "";
		const defined = source.functions.some(
			({ name: own, range }) =>
				own === name &&
				match.index > range[0] &&
				!source.masked.slice(range[0], match.index).includes("(")
		);
		if (!defined) {
			calls.push({
				args: split(source.masked, match.index + match[0].length, ","),
				at: match.index,
				name,
				source,
			});
		}
	}
	return calls;
}

/** The two sides of `a ? b : c`, else the range itself. */
function choices(source: Source, range: Range): Range[] {
	const [start, end] = range;
	const [condition] = split(source.masked, start, "?", end) as [Range];
	if (condition[1] >= end) {
		return [range];
	}
	const from = source.masked.indexOf("?", condition[1]) + 1;
	const [yes] = split(source.masked, from, ":", end) as [Range];
	const no = source.masked.indexOf(":", yes[1]) + 1;
	return [yes, trim(source.masked, [no, end])].flatMap((side) =>
		choices(source, side)
	);
}

/** A string, also one of parts and constants (`"%T\n" ... FIT_NAME`), as written; null for anything else. */
function literal(
	source: Source,
	[start, end]: Range,
	defines: Map<string, string>
): string | null {
	let out = "";
	for (const [from, to] of split(source.masked, start, "...", end)) {
		const part = source.text.slice(from, to);
		const value = part.startsWith('"') ? part.slice(1, -1) : defines.get(part);
		if (value === undefined) {
			return null;
		}
		out += value;
	}
	return out;
}

/** The constants that are a string, of `texts` in this order. */
export function stringDefines(texts: string[]): Map<string, string> {
	const defines = new Map<string, string>();
	for (const text of texts) {
		const source = readSource("", text);
		for (const match of source.masked.matchAll(DEFINE)) {
			const end = match.index + match[0].length;
			const start = end - (match.groups?.value ?? "").length;
			const value = literal(source, trim(source.masked, [start, end]), defines);
			if (value !== null) {
				defines.set(match.groups?.name ?? "", value);
			}
		}
	}
	return defines;
}

/** The kinds of the values in a format text: "%s has %d%%" → ["s", "d"]. */
export function formatKinds(format: string): string[] {
	return [...format.matchAll(SPEC)]
		.map((match) => match.groups?.kind ?? "")
		.filter((kind) => kind !== "");
}

const printsPhrase = (format: string) =>
	formatKinds(format).some((kind) => kind === "t" || kind === "T");

/** The phrase names (`LoadTranslations`) a plugin loads, without ".phrases". */
export function loadedFiles(texts: Iterable<string>): string[] {
	const names = new Set<string>();
	for (const text of texts) {
		const source = readSource("", text);
		for (const match of text.matchAll(LOADS)) {
			if (source.masked.startsWith("LoadTranslations(", match.index)) {
				names.add(match.groups?.name ?? "");
			}
		}
	}
	return [...names];
}

class PhraseReader {
	readonly problems: string[] = [];
	readonly used = new Set<string>();
	private readonly calls: Call[];
	private readonly defines: Map<string, string>;
	private readonly given: string[];
	private readonly phrases: Phrases;
	private readonly sources: Source[];
	private readonly wrappers = new Map<string, Wrapper>();

	constructor(
		sources: Source[],
		phrases: Phrases,
		defines: Map<string, string>,
		given: string[]
	) {
		this.sources = sources;
		this.phrases = phrases;
		this.defines = defines;
		this.given = given;
		this.calls = sources.flatMap(readCalls);
	}

	read() {
		const printed: { range: Range; source: Source }[] = [];
		for (const call of this.calls) {
			for (const [index, arg] of call.args.entries()) {
				for (const side of choices(call.source, arg)) {
					const format = literal(call.source, side, this.defines);
					if (format !== null && printsPhrase(format)) {
						printed.push({ range: arg, source: call.source });
						this.print(call, format, index + 1);
					}
				}
			}
		}
		this.passOn();
		for (const source of this.sources) {
			for (const match of source.text.matchAll(TOKEN)) {
				const inCall = printed.some(
					({ range, source: own }) =>
						own === source && range[0] <= match.index && match.index < range[1]
				);
				if (match[0].startsWith('"') && printsPhrase(match[0]) && !inCall) {
					this.problem(source, match.index, `${match[0]} is in no call`);
				}
			}
		}
	}

	private problem(source: Source, at: number, text: string) {
		const line = source.text.slice(0, at).split("\n").length;
		this.problems.push(`${source.label}:${line}: ${text}`);
	}

	/** Goes through the values of one print and takes the phrases out of them. */
	private print(call: Call, format: string, first: number) {
		const kinds = formatKinds(format);
		let next = first;
		for (const [index, kind] of kinds.entries()) {
			const phrase = call.args[next];
			next += 1;
			if (kind !== "t" && kind !== "T") {
				continue;
			}
			if (kind === "T") {
				const client = call.args[next];
				if (!client || call.source.text[client[0]] === '"') {
					this.problem(call.source, call.at, "%T without a player");
					return;
				}
				next += 1;
			}
			const free = call.args.length - next - (kinds.length - index - 1);
			const values = phrase ? this.valuesOf(call, phrase, free) : null;
			if (values === null) {
				if (!phrase) {
					this.problem(call.source, call.at, "%t without a phrase");
				}
				return;
			}
			next += values;
		}
		if (next !== call.args.length) {
			this.problem(
				call.source,
				call.at,
				`${call.name} gets ${call.args.length - first} values, "${format}" with its phrases takes ${next - first}`
			);
		}
	}

	/** How many values the phrase in this argument takes; null when that is not known. */
	private valuesOf(call: Call, range: Range, free: number): number | null {
		const [start, end] = range;
		const text = call.source.text.slice(start, end);
		if (text === "phrase") {
			return this.addWrapper(call, free) ? free : null;
		}
		if (this.given.includes(`${call.source.label}:${text}`)) {
			return null;
		}
		const counts = choices(call.source, range).map((side) =>
			this.nameOf(call, side)
		);
		if (new Set(counts).size > 1) {
			this.problem(call.source, call.at, `${text}: not the same values`);
			return null;
		}
		return counts[0] ?? null;
	}

	private nameOf(call: Call, [start, end]: Range): number | null {
		const text = call.source.text.slice(start, end);
		if (!text.startsWith('"')) {
			this.problem(
				call.source,
				call.at,
				`${text} is no phrase name (a parameter for one is called phrase)`
			);
			return null;
		}
		const name = text.slice(1, -1);
		const values = this.phrases.get(name);
		if (values === undefined) {
			this.problem(
				call.source,
				call.at,
				`"${name}" is in no phrase file this plugin loads`
			);
			return null;
		}
		this.used.add(name);
		return values;
	}

	private addWrapper(call: Call, values: number): boolean {
		const own = call.source.functions.find(
			({ range }) => range[0] <= call.at && call.at < range[1]
		);
		const index = own?.params.indexOf("phrase") ?? -1;
		if (!own || index === -1) {
			this.problem(call.source, call.at, "phrase is not a parameter here");
			return false;
		}
		const before = this.wrappers.get(own.name);
		if (before && before.values !== values) {
			this.problem(call.source, call.at, `${own.name}: not the same values`);
			return false;
		}
		this.wrappers.set(own.name, { index, values });
		return true;
	}

	/** The callers of the functions with a `phrase`, also through more than one of them. */
	private passOn() {
		// A Map also goes on to what is added on the way.
		for (const [name, { index, values }] of this.wrappers) {
			for (const call of this.calls.filter((other) => other.name === name)) {
				const arg = call.args[index];
				const takes = arg ? this.valuesOf(call, arg, values) : null;
				if (takes !== null && takes !== values) {
					this.problem(
						call.source,
						call.at,
						`${name} gives ${values} values, the phrase takes ${takes}`
					);
				}
			}
		}
	}
}

/**
 * Every phrase the sources of a plugin print and what is wrong with them.
 * `given`: "file.sp:variable" of phrase names that come from SourceMod itself.
 */
export function readUses(
	sources: Map<string, string>,
	phrases: Phrases,
	defines: Map<string, string>,
	given: string[] = []
): { problems: string[]; used: Set<string> } {
	const reader = new PhraseReader(
		[...sources].map(([label, text]) => readSource(label, text)),
		phrases,
		defines,
		given
	);
	reader.read();
	return { problems: reader.problems, used: reader.used };
}

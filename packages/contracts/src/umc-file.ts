/**
 * Reads and writes umc_mapcycle.txt, the map list of Ultimate Mapchooser
 * (Valve KeyValues), with everything in it (titantf/titan#1511):
 *
 *   "umc_mapcycle"
 *   {
 *       "Deathmatch"                         <- a category
 *       {
 *           "maps_invote"   "1"              <- an option of the category
 *           "dm_a" {}                        <- a map
 *           "workshop_1" { "display" "b" }   <- a map with an option
 *           // "dm_c" {}  // it crashes      <- a map that is off, with a note
 *       }
 *       // "Roleplay"                        <- a category that is off
 *       // {
 *       //     "maps_invote"   "0"
 *       //     "rp_a" {}
 *       // }
 *   }
 *
 * parseUmc(writeUmc(x)) gives x again. Other comments become the note of what
 * comes after them (at the end of a category: the note of the category). What
 * has no place is listed in `dropped`, never lost without a word. No imports,
 * so the web editor and the API share this file.
 */

export interface UmcOption {
	key: string;
	value: string;
}

export interface UmcMap {
	map: string;
	/** What staff wrote about it; lines are split by \n. "" for none. */
	note: string;
	/** Commented out: UMC does not see it. */
	off: boolean;
	options: UmcOption[];
}

export interface UmcCategory {
	maps: UmcMap[];
	name: string;
	note: string;
	/** Commented out as a whole, with its maps. */
	off: boolean;
	options: UmcOption[];
}

export interface UmcFile {
	categories: UmcCategory[];
	/** What has no place in a category, as typed. */
	dropped: string[];
}

/* --------------------------------- reading --------------------------------- */

/** `depth`: how many `//` stand before it (0: live). */
interface Token {
	depth: number;
	kind: "close" | "note" | "open" | "text";
	line: number;
	/** A comment behind something on its line. */
	trailing: boolean;
	value: string;
}

interface Node {
	block: Node[] | null;
	key: string;
	notes: string[];
	off: boolean;
	value: string;
}

/** A block while it is read. */
interface Block {
	depth: number;
	nodes: Node[];
	owner: string[];
	/** Notes for the next block inside of this one. */
	waiting: string[];
}

const NEWLINE_RE = /\r?\n/;
const COMMENT_RE = /^(?:\/\/\s*)+/;
/** Commented-out lines of the file: nothing but quoted names and braces. */
const CODE_RE = /^(?:\s*(?:"[^"]*"|[{}]))+\s*(?:\/\/.*)?$/;
const PART_RE = /\/\/.*|"[^"]*"?|[{}]|(?:(?!\/\/)[^\s{}"])+/g;
const SLASHES_RE = /^[/\s]+/;

const noteText = (raw: string) => raw.replace(SLASHES_RE, "").trim();

function kindOf(part: string): Token["kind"] {
	if (part === "{") {
		return "open";
	}
	if (part === "}") {
		return "close";
	}
	return part.startsWith("//") ? "note" : "text";
}

function lineTokens(text: string, line: number): Token[] {
	const body = text.trim();
	const comment = COMMENT_RE.exec(body)?.[0] ?? "";
	const rest = body.slice(comment.length);
	const depth = comment.split("//").length - 1;
	if (depth > 0 && !CODE_RE.test(rest)) {
		return rest
			? [{ depth, kind: "note", line, trailing: false, value: rest }]
			: [];
	}
	return [...rest.matchAll(PART_RE)].map(([part], index) => {
		const kind = kindOf(part);
		return {
			depth,
			kind,
			line,
			trailing: index > 0,
			value: kind === "note" ? noteText(part) : part.replaceAll('"', ""),
		};
	});
}

class Reader {
	readonly dropped: string[] = [];
	private at = 0;
	private readonly tokens: Token[];

	constructor(text: string) {
		this.tokens = text.split(NEWLINE_RE).flatMap(lineTokens);
	}

	/** Everything outside of all blocks. */
	top(): Node[] {
		const nodes: Node[] = [];
		while (this.at < this.tokens.length) {
			// A closing brace too many ends a block: go on behind it.
			nodes.push(...this.block(0, this.dropped));
		}
		return nodes;
	}

	/**
	 * What stands in a block opened at `depth`, up to its closing brace.
	 * `owner`: the notes of the block itself; `name`: its key.
	 */
	private block(depth: number, owner: string[], name?: string): Node[] {
		const to: Block = { depth, nodes: [], owner, waiting: [] };
		let token = this.inside(depth, name);
		while (token) {
			this.take(token, to);
			token = this.inside(depth, name);
		}
		owner.push(...to.waiting);
		return to.nodes;
	}

	/** The next token of a block; undefined at the end of it. */
	private inside(depth: number, name?: string): Token | undefined {
		const token = this.tokens[this.at];
		// Less commented out than the block: its closing brace is missing.
		if (!token || token.depth < depth) {
			if (name !== undefined) {
				this.dropped.push(`"${name}" has no closing brace`);
			}
			return undefined;
		}
		this.at += 1;
		return token.kind === "close" && token.depth === depth ? undefined : token;
	}

	/** Puts a token, and what belongs to it, in its place in the block. */
	private take(token: Token, { depth, nodes, owner, waiting }: Block): void {
		if (token.kind === "note") {
			const last = nodes.at(-1);
			const behind = last?.block ? last.notes : owner;
			(token.trailing ? behind : waiting).push(token.value);
			return;
		}
		if (token.kind !== "text") {
			this.dropped.push(token.value);
			return;
		}
		const node = this.node(token, depth);
		if (typeof node === "string") {
			waiting.push(node);
			return;
		}
		if (node.block) {
			node.notes.unshift(...waiting.splice(0));
		}
		nodes.push(node);
	}

	/**
	 * The key at `token` with its value or its block. As text when it is
	 * neither, or an option that is commented out: that is a note.
	 */
	private node(token: Token, depth: number): Node | string {
		const off = token.depth > depth;
		const key = token.value.trim();
		const start = this.at;
		const notes: string[] = [];
		let comment = this.tokens[this.at];
		while (comment?.kind === "note" && comment.depth >= token.depth) {
			notes.push(comment.value);
			this.at += 1;
			comment = this.tokens[this.at];
		}
		if (this.next(token)?.kind === "open") {
			this.at += 1;
			const block = this.block(token.depth, notes, key);
			return { block, key, notes, off, value: "" };
		}
		this.at = start;
		const next = this.next(token);
		if (next?.kind !== "text" || (off && next.line !== token.line)) {
			return `"${key}"`;
		}
		this.at += 1;
		return off
			? `"${key}" "${next.value}"`
			: { block: null, key, notes: [], off, value: next.value };
	}

	/** The token to read next, when it is commented out just like `token`. */
	private next(token: Token): Token | undefined {
		const next = this.tokens[this.at];
		return next?.depth === token.depth ? next : undefined;
	}
}

const optionsOf = (block: readonly Node[]): UmcOption[] =>
	block
		.filter((node) => node.block === null)
		.map(({ key, value }) => ({ key, value }));

const joined = (notes: readonly string[]) => notes.filter(Boolean).join("\n");

function mapOf(node: Node, dropped: string[]): UmcMap {
	const block = node.block ?? [];
	for (const inner of block) {
		if (inner.block) {
			dropped.push(`"${inner.key}" inside of "${node.key}"`);
		}
	}
	return {
		map: node.key,
		note: joined(node.notes),
		off: node.off,
		options: optionsOf(block),
	};
}

const ROOT = "umc_mapcycle";
/** First line of a file a game server wrote for its pool (mappool.sp). */
const MARKER_RE = /^titan map pool /;
const hasMaps = (node: Node) => node.block?.some((child) => child.block);

/** The categories: inside of "umc_mapcycle", or a paste of them alone. */
function categoryNodes(top: readonly Node[], dropped: string[]) {
	const root =
		top.find((node) => node.block && node.key.toLowerCase() === ROOT) ??
		(top.length === 1 && top[0]?.block?.some(hasMaps) ? top[0] : undefined);
	if (!root?.block) {
		return top;
	}
	dropped.push(
		...root.notes.filter((note) => !MARKER_RE.test(note)),
		...top.filter((node) => node !== root).map(({ key }) => `"${key}"`)
	);
	return root.block;
}

/** The whole of a umc_mapcycle.txt, in file order. */
export function parseUmc(text: string): UmcFile {
	const reader = new Reader(text);
	const top = reader.top();
	const { dropped } = reader;
	const categories: UmcCategory[] = [];
	for (const node of categoryNodes(top, dropped)) {
		if (node.block) {
			categories.push({
				maps: node.block
					.filter((child) => child.block)
					.map((child) => mapOf(child, dropped)),
				name: node.key,
				note: joined(node.notes),
				off: node.off,
				options: optionsOf(node.block),
			});
		} else {
			dropped.push(`"${node.key}" "${node.value}"`);
		}
	}
	return { categories, dropped: dropped.filter(Boolean) };
}

/* --------------------------------- writing --------------------------------- */

const INDENT = "    ";
/** Longer notes stand above their map, so no line gets too long to read. */
const NOTE_BEHIND_MAX = 200;

/** A line of a note that would be read back as a part of the file. */
export const isUmcCode = (line: string): boolean =>
	CODE_RE.test(line) && (line.includes("{") || line.includes("}"));

const optionLine = ({ key, value }: UmcOption) => `"${key}"   "${value}"`;

const noteLines = (note: string, before: string) =>
	note ? note.split("\n").map((line) => `${before}// ${line}`) : [];

function mapLines({ map, note, off, options }: UmcMap): string[] {
	const before = off ? "// " : "";
	const [first] = options;
	if (first && options.length > 1) {
		return [
			...noteLines(note, ""),
			`${before}"${map}"`,
			`${before}{`,
			...options.map((option) => `${before}${INDENT}${optionLine(option)}`),
			`${before}}`,
		];
	}
	const line = first
		? `${before}"${map}" { "${first.key}" "${first.value}" }`
		: `${before}"${map}" {}`;
	return note && !note.includes("\n") && note.length <= NOTE_BEHIND_MAX
		? [`${line}  // ${note}`]
		: [...noteLines(note, ""), line];
}

function categoryLines(category: UmcCategory): string[] {
	const { maps, name, note, off, options } = category;
	const before = off ? "// " : "";
	const inside = [
		...options.map(optionLine),
		...(options.length > 0 && maps.length > 0 ? [""] : []),
		...maps.flatMap(mapLines),
	];
	return [
		...noteLines(note, ""),
		`${before}"${name}"`,
		`${before}{`,
		...inside.map((line) => `${before}${line && INDENT}${line}`.trimEnd()),
		`${before}}`,
	];
}

/** The lines of the file. Names, values and notes hold no quotes of their own. */
export function writeUmc(categories: readonly UmcCategory[]): string[] {
	return [
		`"${ROOT}"`,
		"{",
		...categories.flatMap((category, index) => [
			...(index > 0 ? [""] : []),
			...categoryLines(category).map((line) =>
				line ? `${INDENT}${line}` : ""
			),
		]),
		"}",
	];
}

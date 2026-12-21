/**
 * SourcePawn text helpers for the include parser (scripts/game/docs-gen-inc.ts):
 * comments, top-level splits, doc comments (`@param`, `@return`), brace
 * blocks, enums and typesets. Part of the developer docs (titantf/titan#1258).
 */

export interface EnumMember {
	doc: string;
	name: string;
	value: string;
}

export interface EnumDecl {
	doc: string;
	members: EnumMember[];
	name: string;
}

export interface TypesetDecl {
	doc: string;
	name: string;
	signatures: string[];
}

const BLOCK_START_RE = /^\/\*\*?\s?/u;
const BLOCK_END_RE = /\s*\*\/\s*$/u;
const BLOCK_STAR_RE = /^\s*\*\s?/u;
const BLOCK_COMMENT_RE = /\/\*[\s\S]*?\*\//gu;
const NOT_NEWLINE_RE = /[^\n]/gu;
const TAG_RE = /^@(?<tag>param|return|returns)\b\s*(?<rest>.*)$/u;
const PARAM_TAG_RE = /^(?<name>\w+)\s*(?<text>.*)$/u;
const MEMBER_RE = /^(?<name>\w+)\s*(?:=\s*(?<value>.+))?$/u;
const INT_RE = /^-?\d+$/u;
const FUNCTION_SIG_RE = /\bfunction\b[^;]*;/gu;
const SPACES_RE = /\s+/gu;

/** Code and `//` comment of one line (a `//` inside a string is code). */
export function splitLineComment(line: string): {
	code: string;
	comment: string;
} {
	let quote = "";
	for (let i = 0; i < line.length; i += 1) {
		const c = line[i];
		if (quote) {
			if (c === "\\") {
				i += 1;
			} else if (c === quote) {
				quote = "";
			}
		} else if (c === '"' || c === "'") {
			quote = c;
		} else if (c === "/" && line[i + 1] === "/") {
			return { code: line.slice(0, i), comment: line.slice(i + 2).trim() };
		}
	}
	return { code: line, comment: "" };
}

/** Remove // and block comments, keeping strings and line breaks. */
export function stripSpComments(text: string): string {
	return text
		.replace(BLOCK_COMMENT_RE, (block) => block.replace(NOT_NEWLINE_RE, " "))
		.split("\n")
		.map((line) => splitLineComment(line).code)
		.join("\n");
}

/** Split at top-level `sep` (outside brackets and strings). */
export function splitTopLevel(text: string, sep: string, max = 0): string[] {
	const parts: string[] = [];
	let depth = 0;
	let quote = "";
	let current = "";
	for (let i = 0; i < text.length; i += 1) {
		const c = text[i] ?? "";
		if (quote) {
			current += c;
			if (c === "\\") {
				current += text[i + 1] ?? "";
				i += 1;
			} else if (c === quote) {
				quote = "";
			}
			continue;
		}
		if (c === '"' || c === "'") {
			quote = c;
		} else if ("([{".includes(c)) {
			depth += 1;
		} else if (")]}".includes(c)) {
			depth -= 1;
		} else if (
			c === sep &&
			depth === 0 &&
			(max === 0 || parts.length < max - 1)
		) {
			parts.push(current);
			current = "";
			continue;
		}
		current += c;
	}
	parts.push(current);
	return parts;
}

export interface DocComment {
	params: Map<string, string>;
	returns: string;
	text: string;
}

/** Description, `@param` and `@return` of comment lines (markers removed). */
export function parseDoc(lines: string[]): DocComment {
	const params = new Map<string, string>();
	const text: string[] = [];
	let returns = "";
	let target: { kind: "param"; name: string } | { kind: "return" } | null =
		null;
	for (const raw of lines) {
		const line = raw.trim();
		const tag = TAG_RE.exec(line);
		if (tag?.groups) {
			if (tag.groups.tag === "param") {
				const p = PARAM_TAG_RE.exec(tag.groups.rest ?? "");
				const name = p?.groups?.name ?? "";
				params.set(name, p?.groups?.text ?? "");
				target = { kind: "param", name };
			} else {
				returns = tag.groups.rest ?? "";
				target = { kind: "return" };
			}
		} else if (target && line !== "") {
			if (target.kind === "param") {
				const { name } = target;
				params.set(name, `${params.get(name) ?? ""} ${line}`.trim());
			} else {
				returns = `${returns} ${line}`.trim();
			}
		} else if (!target) {
			text.push(line);
		}
	}
	return { params, returns, text: text.join("\n").trim() };
}

/** Lines of a comment block starting at `start`; returns the index after it. */
export function readBlock(lines: string[], start: number) {
	const body: string[] = [];
	let i = start;
	while (i < lines.length) {
		const line = lines[i] ?? "";
		const done = line.includes("*/");
		let text = i === start ? line.trim().replace(BLOCK_START_RE, "") : line;
		text = text.replace(BLOCK_END_RE, "");
		body.push(i === start ? text : text.replace(BLOCK_STAR_RE, ""));
		i += 1;
		if (done) {
			break;
		}
	}
	return { body: body.map((l) => l.trimEnd()), next: i };
}

/** Lines from `start` up to and including the first that matches `end`. */
export function readUntil(
	lines: string[],
	start: number,
	end: (code: string) => boolean
) {
	const chunk: string[] = [];
	let i = start;
	while (i < lines.length) {
		const line = lines[i] ?? "";
		chunk.push(line);
		i += 1;
		if (end(splitLineComment(line).code)) {
			break;
		}
	}
	return { chunk, next: i };
}

/** Lines from `start` through the line that closes its first `{` block. */
export function readBraced(lines: string[], start: number) {
	const chunk: string[] = [];
	let depth = 0;
	let opened = false;
	let i = start;
	while (i < lines.length) {
		const line = lines[i] ?? "";
		chunk.push(line);
		for (const c of splitLineComment(line).code) {
			if (c === "{") {
				depth += 1;
				opened = true;
			} else if (c === "}") {
				depth -= 1;
			}
		}
		i += 1;
		if (opened && depth === 0) {
			break;
		}
	}
	return { chunk, next: i };
}

/** A stock: its signature lines, then its body skipped by brace depth. */
export function readStock(lines: string[], start: number) {
	const sig = readUntil(lines, start, (code) => code.includes(")"));
	return { chunk: sig.chunk, next: readBraced(lines, start).next };
}

function bodyOf(chunk: string[]): string[] {
	const text = chunk.join("\n");
	const open = text.indexOf("{");
	const close = text.lastIndexOf("}");
	return open === -1 || close < open
		? []
		: text.slice(open + 1, close).split("\n");
}

/** Members of an enum body, with leading `/** *\/` or trailing `//` docs. */
export function parseEnum(
	name: string,
	doc: string,
	chunk: string[]
): EnumDecl {
	const members: EnumMember[] = [];
	const lines = bodyOf(chunk);
	let pending: string[] = [];
	let last: EnumMember | null = null;
	let lastHadComment = false;
	let next = 0;
	for (let i = 0; i < lines.length; i += 1) {
		const t = (lines[i] ?? "").trim();
		if (t.startsWith("/*")) {
			const block = readBlock(lines, i);
			pending = block.body;
			i = block.next - 1;
			continue;
		}
		const { code, comment } = splitLineComment(t);
		if (code.trim() === "") {
			if (comment && last && lastHadComment) {
				last.doc = `${last.doc} ${comment}`;
			} else if (comment) {
				pending.push(comment);
			}
			continue;
		}
		const names = code
			.split(",")
			.map((s) => s.trim())
			.filter(Boolean);
		for (const raw of names) {
			const m = MEMBER_RE.exec(raw);
			if (!m?.groups?.name) {
				throw new Error(`enum ${name}: cannot read the member "${raw}"`);
			}
			const explicit = m.groups.value?.trim();
			const value = explicit ?? String(next);
			next = INT_RE.test(value) ? Number(value) + 1 : next + 1;
			last = {
				doc: parseDoc(pending).text.replaceAll("\n", " "),
				name: m.groups.name,
				value,
			};
			members.push(last);
			pending = [];
		}
		lastHadComment = comment !== "";
		if (last && comment) {
			last.doc = `${last.doc} ${comment}`.trim();
		}
	}
	return { doc, members, name };
}

export function parseTypeset(
	name: string,
	doc: string[],
	chunk: string[]
): TypesetDecl {
	const notes = [...doc];
	for (const line of bodyOf(chunk)) {
		const { comment } = splitLineComment(line.trim());
		if (comment) {
			notes.push(comment);
		}
	}
	const code = stripSpComments(bodyOf(chunk).join("\n"));
	const signatures = [...code.matchAll(FUNCTION_SIG_RE)].map((m) =>
		m[0].replace(SPACES_RE, " ").trim()
	);
	return { doc: parseDoc(notes).text, name, signatures };
}

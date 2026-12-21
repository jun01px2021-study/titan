/**
 * Reads a SourcePawn include (.inc) the way the developer docs need it:
 * every `native`, `forward` and `stock` with its doc comment, parameters and
 * return type, the enums and typesets they use, the `// ---- group ----`
 * headings, the file's header comment and its `SharedPlugin` block.
 * Used by scripts/game/docs-gen-natives.ts (titantf/titan#1258).
 *
 * A declaration this parser cannot read throws, so a new pattern fails
 * `bun run docs:gen --check` instead of silently leaving the docs.
 */

import {
	type DocComment,
	type EnumDecl,
	parseDoc,
	parseEnum,
	parseTypeset,
	readBlock,
	readBraced,
	readStock,
	readUntil,
	splitLineComment,
	splitTopLevel,
	type TypesetDecl,
} from "./docs-gen-sp";

export type { EnumDecl, EnumMember, TypesetDecl } from "./docs-gen-sp";

export type DeclKind = "forward" | "native" | "stock";

export interface Param {
	byRef: boolean;
	default: string | null;
	doc: string;
	name: string;
	type: string;
}

export interface Decl {
	doc: string;
	group: string | null;
	kind: DeclKind;
	line: number;
	name: string;
	params: Param[];
	returnDoc: string;
	returns: string;
	/** Normalised declaration, without a stock's body. */
	signature: string;
}

export interface IncludeDoc {
	/** True when the SharedPlugin is never required (no REQUIRE_PLUGIN switch). */
	alwaysOptional: boolean;
	decls: Decl[];
	defines: Map<string, string>;
	enums: EnumDecl[];
	/** Note under a `// ---- group ----` heading that covers the group. */
	groupNotes: Map<string, string>;
	/** Header comment lines (before the first code line), `//` removed. */
	header: string[];
	/** `name` of the SharedPlugin block (defines resolved), else null. */
	library: string | null;
	/** `file` of the SharedPlugin block ("titan-api.smx"), else null. */
	pluginFile: string | null;
	typesets: TypesetDecl[];
}

const LINE_COMMENT_RE = /^\/\/\s?/u;
const SPACES_RE = /\s+/gu;
const SECTION_RE = /^\/\/\s*-{2,}\s*(?<title>.+?)\s*-{2,}\s*$/u;
const DEFINE_RE = /^#\s*define\s+(?<name>\w+)\s+"(?<value>[^"]*)"/u;
const DECL_START_RE = /^(?:native|forward)\b/u;
const STOCK_START_RE = /^stock\b/u;
/** `stock int g_x[MAXPLAYERS + 1];`: a global, not a function. */
const STOCK_VAR_RE = /^stock\s+(?:const\s+)?[\w:]+\s+\w+\s*(?:\[|=|;)/u;
const TRAILING_SEMI_RE = /;$/u;
/** Blocks skipped whole (by brace depth): not part of the native docs. */
const SKIPPED_BLOCK_RE = /^(?:enum\s+struct|methodmap)\b/u;
const ENUM_START_RE = /^enum\s+(?<name>\w+)/u;
const TYPESET_START_RE = /^typeset\s+(?<name>\w+)/u;
const SHARED_START_RE = /^public\s+SharedPlugin\b/u;
const SIG_RE =
	/^(?<kind>native|forward|stock)\s+(?:static\s+)?(?<ret>\w+(?:\[\])?)\s+(?<name>\w+)\s*\((?<params>[\s\S]*)\)$/u;
const PARAM_RE =
	/^(?<type>.*?)\s*(?<ref>&)?\s*(?<name>\w+)(?<dims>(?:\s*\[[^\]]*\])*)$/u;
const VARIADIC_RE = /^(?<type>[\w:]*)\s*\.\.\.$/u;
const SHARED_NAME_RE = /\bname\s*=\s*(?:"(?<lit>[^"]*)"|(?<ident>\w+))/u;
const SHARED_FILE_RE = /\bfile\s*=\s*"(?<file>[^"]*)"/u;
const DIMS_SPACE_RE = /\s+/gu;

function parseParam(raw: string, docs: Map<string, string>, where: string) {
	const variadic = VARIADIC_RE.exec(raw.trim())?.groups;
	if (variadic) {
		const type = `${variadic.type ?? ""} ...`.trim();
		return {
			byRef: false,
			default: null,
			doc: docs.get("...") ?? "",
			name: "...",
			type,
		};
	}
	const [decl = "", def] = splitTopLevel(raw, "=", 2);
	const m = PARAM_RE.exec(decl.trim().replace(SPACES_RE, " "));
	if (!m?.groups?.name) {
		throw new Error(`${where}: cannot read the parameter "${raw.trim()}"`);
	}
	const dims = (m.groups.dims ?? "").replace(DIMS_SPACE_RE, "");
	return {
		byRef: Boolean(m.groups.ref),
		default: def === undefined ? null : def.trim(),
		doc: docs.get(m.groups.name) ?? "",
		name: m.groups.name,
		type: `${m.groups.type ?? ""}${dims}`.trim(),
	};
}

/** One declaration statement (`native …;`, `forward …;`, `stock …(…)`). */
export function parseSignature(
	statement: string,
	doc: DocComment,
	where: string
): Omit<Decl, "group" | "line"> {
	const flat = statement
		.replace(SPACES_RE, " ")
		.trim()
		.replace(TRAILING_SEMI_RE, "");
	const m = SIG_RE.exec(flat);
	if (!m?.groups) {
		throw new Error(
			`${where}: cannot read the declaration "${flat}" (teach scripts/game/docs-gen-inc.ts this pattern)`
		);
	}
	const inner = (m.groups.params ?? "").trim();
	const rawParams = inner === "" ? [] : splitTopLevel(inner, ",");
	const params = rawParams.map((p) => parseParam(p, doc.params, where));
	const kind = m.groups.kind as DeclKind;
	const parts = rawParams.map((p) => p.trim());
	return {
		doc: doc.text,
		kind,
		name: m.groups.name ?? "",
		params,
		returnDoc: doc.returns,
		returns: m.groups.ret ?? "",
		signature: `${kind} ${m.groups.ret} ${m.groups.name}(${parts.join(", ")})${kind === "stock" ? "" : ";"}`,
	};
}

function headerOf(lines: string[]): string[] {
	const header: string[] = [];
	for (const line of lines) {
		const t = line.trim();
		if (!t.startsWith("//")) {
			break;
		}
		header.push(t.replace(LINE_COMMENT_RE, ""));
	}
	return header;
}

function readShared(chunk: string[], defines: Map<string, string>) {
	const text = chunk.join("\n");
	const name = SHARED_NAME_RE.exec(text)?.groups;
	const ident = name?.ident ? defines.get(name.ident) : undefined;
	return {
		alwaysOptional: !text.includes("REQUIRE_PLUGIN"),
		library: name?.lit ?? ident ?? null,
		pluginFile: SHARED_FILE_RE.exec(text)?.groups?.file ?? null,
	};
}

interface ParseState {
	group: string | null;
	/** True while the pending comment directly follows a `// ---- group ----`. */
	intro: boolean;
	lines: string[];
	out: IncludeDoc;
	pending: string[];
	rel: string;
}

/**
 * A native, forward or stock at `i`. A comment right under a group heading
 * describes the whole group unless it names the declaration.
 */
function readDecl(st: ParseState, i: number): number {
	const t = (st.lines[i] ?? "").trim();
	const stock = STOCK_START_RE.test(t);
	const read = stock
		? readStock(st.lines, i)
		: readUntil(st.lines, i, (line) => line.includes(";"));
	const trailing: string[] = [];
	const codes = read.chunk.map((line) => {
		const parts = splitLineComment(line);
		if (parts.comment) {
			trailing.push(parts.comment);
		}
		return parts.code;
	});
	const code = codes.join(" ");
	const statement = stock ? code.slice(0, code.lastIndexOf(")") + 1) : code;
	const where = `${st.rel}:${i + 1}`;
	let lead = st.pending;
	const head = parseSignature(statement, parseDoc([]), where);
	if (
		st.intro &&
		st.group &&
		lead.length > 0 &&
		!lead.join(" ").includes(head.name)
	) {
		st.out.groupNotes.set(st.group, parseDoc(lead).text);
		lead = [];
	}
	const doc = parseDoc([...lead, ...trailing]);
	st.out.decls.push({
		...parseSignature(statement, doc, where),
		group: st.group,
		line: i + 1,
	});
	st.pending = [];
	st.intro = false;
	return read.next;
}

function readComment(st: ParseState, t: string, i: number): number {
	if (t.startsWith("/*")) {
		const block = readBlock(st.lines, i);
		st.pending = block.body;
		return block.next;
	}
	const section = SECTION_RE.exec(t)?.groups?.title;
	if (section) {
		st.group = section;
		st.pending = [];
		st.intro = true;
	} else {
		st.pending.push(t.replace(LINE_COMMENT_RE, ""));
	}
	return i + 1;
}

function readType(st: ParseState, t: string, i: number): number {
	const read = readBraced(st.lines, i);
	const enumName = ENUM_START_RE.exec(t)?.groups?.name;
	if (enumName) {
		st.out.enums.push(
			parseEnum(enumName, parseDoc(st.pending).text, read.chunk)
		);
	} else {
		const name = TYPESET_START_RE.exec(t)?.groups?.name ?? "";
		st.out.typesets.push(parseTypeset(name, st.pending, read.chunk));
	}
	return read.next;
}

/** One top-level line (or block) at `i`; returns the next index. */
function step(st: ParseState, i: number): number {
	const t = (st.lines[i] ?? "").trim();
	if (t.startsWith("/*") || t.startsWith("//")) {
		return readComment(st, t, i);
	}
	if (
		DECL_START_RE.test(t) ||
		(STOCK_START_RE.test(t) && !STOCK_VAR_RE.test(t))
	) {
		return readDecl(st, i);
	}
	let next = i + 1;
	if (SKIPPED_BLOCK_RE.test(t)) {
		({ next } = readBraced(st.lines, i));
	} else if (STOCK_VAR_RE.test(t)) {
		({ next } = readUntil(st.lines, i, (code) => code.includes(";")));
	} else if (ENUM_START_RE.test(t) || TYPESET_START_RE.test(t)) {
		next = readType(st, t, i);
	} else if (SHARED_START_RE.test(t)) {
		const read = readBraced(st.lines, i);
		Object.assign(st.out, readShared(read.chunk, st.out.defines));
		({ next } = read);
	} else {
		const define = DEFINE_RE.exec(t)?.groups;
		if (define?.name) {
			st.out.defines.set(define.name, define.value ?? "");
		}
	}
	st.pending = [];
	st.intro = false;
	return next;
}

/** Parse one include file; `rel` names it in errors. */
export function parseInclude(text: string, rel: string): IncludeDoc {
	const lines = text.replaceAll("\r", "").split("\n");
	const header = headerOf(lines);
	const st: ParseState = {
		group: null,
		intro: false,
		lines,
		out: {
			alwaysOptional: false,
			decls: [],
			defines: new Map(),
			enums: [],
			groupNotes: new Map(),
			header,
			library: null,
			pluginFile: null,
			typesets: [],
		},
		pending: [],
		rel,
	};
	let i = header.length;
	while (i < lines.length) {
		i = step(st, i);
	}
	return st.out;
}

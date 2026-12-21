/**
 * MDX of the plugin natives reference (scripts/game/docs-gen-natives.ts,
 * titantf/titan#1258): escaped prose, one block per native, forward or stock
 * (signature, parameters, return value, a short example call when the doc
 * comment gives enough to write a correct one), and the enum and typeset
 * blocks.
 */

import type { Decl, EnumDecl, Param, TypesetDecl } from "./docs-gen-inc";
import { splitTopLevel } from "./docs-gen-sp";

const MDX_RE = /[<>{}|\\*_[\]`]/gu;
const NEWLINE_RE = /\s*\n\s*/gu;
const CODE_SPAN_RE = /(?<span>`[^`\n]+`)/u;
const CODE_PIPE_RE = /\|/gu;
const BULLET_RE = /^[-*]\s+/u;
/** Signatures longer than this put one parameter per line. */
const SIGNATURE_WIDTH = 100;

/** Plain text (MDX and Markdown escaped, one line). */
export const text = (s: string): string =>
	s.replace(NEWLINE_RE, " ").replace(MDX_RE, (c) => `\\${c}`);

/** Doc text that may hold `code spans`: only the text around them is escaped. */
export const prose = (s: string, cell = false): string =>
	s
		.replace(NEWLINE_RE, " ")
		.split(CODE_SPAN_RE)
		.map((part, i) => {
			if (i % 2 === 0) {
				return text(part);
			}
			return cell ? part.replace(CODE_PIPE_RE, "\\|") : part;
		})
		.join("");

/** Inline code for a table cell. */
export const code = (s: string): string =>
	`\`${s.replace(CODE_PIPE_RE, "\\|")}\``;

/** Paragraphs and `- ` list items of a comment (blank lines split them). */
export function paragraphs(doc: string): string[] {
	const out: string[] = [];
	let current: string[] = [];
	let bullet = false;
	const flush = () => {
		if (current.length > 0) {
			const body = prose(current.join(" "));
			out.push(bullet ? `- ${body}` : body);
		}
		current = [];
		bullet = false;
	};
	for (const raw of doc.split("\n")) {
		const line = raw.trim();
		if (line === "") {
			flush();
		} else if (BULLET_RE.test(line)) {
			flush();
			bullet = true;
			current.push(line.replace(BULLET_RE, ""));
		} else {
			current.push(line);
		}
	}
	flush();
	return out;
}

/** A Markdown table; throws when it has no rows (no empty sections ship). */
export function table(what: string, head: string[], rows: string[][]): string {
	if (rows.length === 0) {
		throw new Error(`docs-gen-natives: ${what} has no rows`);
	}
	const line = (cells: string[]) => `| ${cells.join(" | ")} |`;
	return [line(head), line(head.map(() => "---")), ...rows.map(line)].join(
		"\n"
	);
}

const codeBlock = (lines: string[]) => ["```c", ...lines, "```"].join("\n");

/** The declaration, one parameter per line when it is long. */
function signatureLines(d: Decl): string[] {
	if (d.signature.length <= SIGNATURE_WIDTH || d.params.length < 2) {
		return [d.signature];
	}
	const open = d.signature.indexOf("(");
	const close = d.signature.lastIndexOf(")");
	const parts = splitTopLevel(d.signature.slice(open + 1, close), ",").map(
		(p) => p.trim()
	);
	return [
		d.signature.slice(0, open + 1),
		...parts.map((p, i) => `\t${p}${i < parts.length - 1 ? "," : ""}`),
		d.signature.slice(close),
	];
}

const DEFAULT_BUFFER = 256;
/** "Use 128 cells": the buffer size the doc asks for. */
const CELLS_RE = /\b(?<n>\d+) cells\b/u;
const LITERAL_RE = /"(?<lit>[^"\\]*)"/u;
const MAXLEN_RE = /(?:maxlen|maxlength|len|length|size)$/iu;
/** A by-reference scalar (`int &value`, `TitanLoadRetry &state`). */
const SCALAR_RE = /^\w+$/u;
const BOOL_NAME_RE = /^(?:Is|Has|Can)[A-Z]/u;

const documented = (d: Decl) =>
	d.doc !== "" || d.returnDoc !== "" || d.params.some((p) => p.doc !== "");

const isBuffer = (p: Param, next: Param | undefined) =>
	p.type === "char[]" &&
	next?.type === "int" &&
	MAXLEN_RE.test(next.name) &&
	next.default === null;

/** Name of the example's result variable. */
function resultName(d: Decl, taken: Set<string>): string | null {
	const tail = d.name.slice(d.name.lastIndexOf("_") + 1);
	let name = "result";
	if (d.returns === "bool") {
		name = BOOL_NAME_RE.test(tail)
			? `${tail.charAt(0).toLowerCase()}${tail.slice(1)}`
			: "ok";
	}
	if (!taken.has(name)) {
		return name;
	}
	return taken.has("result") ? null : "result";
}

/**
 * A short call of a native or stock, or null when the doc comment does not
 * give every required argument: `client`, a `char[]` buffer with its size, a
 * by-reference scalar, or a string the `@param` doc quotes. Defaulted
 * arguments are left out (`_` when a required one follows).
 */
export function exampleCall(d: Decl): string[] | null {
	if (d.kind === "forward" || d.returns.includes("[") || !documented(d)) {
		return null;
	}
	let required = 0;
	for (const [at, p] of d.params.entries()) {
		if (p.default === null) {
			required = at + 1;
		}
	}
	const params = d.params.slice(0, required);
	const locals: string[] = [];
	const args: string[] = [];
	const taken = new Set<string>(["client"]);
	let i = 0;
	while (i < params.length) {
		const p = params[i] as Param;
		const next = params[i + 1];
		i += 1;
		const literal =
			p.type === "const char[]" ? LITERAL_RE.exec(p.doc)?.groups?.lit : null;
		if (p.default !== null) {
			args.push("_");
		} else if (p.name === "client" && p.type === "int" && !p.byRef) {
			args.push("client");
		} else if (isBuffer(p, next)) {
			const size = CELLS_RE.exec(d.doc)?.groups?.n ?? String(DEFAULT_BUFFER);
			locals.push(`char ${p.name}[${size}];`);
			args.push(p.name, `sizeof(${p.name})`);
			taken.add(p.name);
			i += 1;
		} else if (p.byRef && SCALAR_RE.test(p.type)) {
			locals.push(`${p.type} ${p.name};`);
			args.push(p.name);
			taken.add(p.name);
		} else if (literal !== null && literal !== undefined) {
			args.push(`"${literal}"`);
		} else {
			return null;
		}
	}
	const call = `${d.name}(${args.join(", ")});`;
	if (d.returns === "void") {
		return [...locals, call];
	}
	const name = resultName(d, taken);
	return name === null ? null : [...locals, `${d.returns} ${name} = ${call}`];
}

/** One native, forward or stock: heading, doc, signature, parameters, return, example. */
export function declBlock(d: Decl): string {
	const parts = [`### \`${d.name}\``, ...paragraphs(d.doc)];
	parts.push(codeBlock(signatureLines(d)));
	if (d.params.some((p) => p.doc !== "")) {
		parts.push(
			table(
				`${d.name} parameters`,
				["Parameter", "Type", "Description"],
				d.params.map((p) => [
					code(p.name),
					code(`${p.type}${p.byRef ? " &" : ""}`),
					prose(p.doc, true),
				])
			)
		);
	}
	if (d.returnDoc !== "") {
		const what = d.kind === "forward" ? "Your handler returns" : "Returns";
		parts.push(`${what} \`${d.returns}\`: ${prose(d.returnDoc)}`);
	}
	const example = exampleCall(d);
	if (example) {
		parts.push(`Example:\n\n${codeBlock(example)}`);
	}
	return parts.join("\n\n");
}

/** An enum's members; the Meaning column only when a member has a comment. */
export function enumBlock(e: EnumDecl): string {
	const meaning = e.members.some((m) => m.doc !== "");
	return [
		`### \`${e.name}\``,
		...paragraphs(e.doc),
		table(
			`enum ${e.name}`,
			meaning ? ["Name", "Value", "Meaning"] : ["Name", "Value"],
			e.members.map((m) => [
				code(m.name),
				code(m.value),
				...(meaning ? [prose(m.doc, true)] : []),
			])
		),
	].join("\n\n");
}

export function typesetBlock(t: TypesetDecl): string {
	if (t.signatures.length === 0) {
		throw new Error(`docs-gen-natives: typeset ${t.name} has no function`);
	}
	return [
		`### \`${t.name}\``,
		...paragraphs(t.doc),
		codeBlock([
			`typeset ${t.name}`,
			"{",
			...t.signatures.map((s) => `\t${s}`),
			"};",
		]),
	].join("\n\n");
}

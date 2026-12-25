// Cards and panels have no outline (`bun run check:hygiene`): a card shows by
// its fill (bg-card, or bg-tint inside another card), like the shared Card in
// packages/ui. A ring stays where it says something: focus, selected, quality.
// Controls (chips, inputs, menus, empty slots) and printed pages are listed.
// Both the classes in .tsx files and the rules in .css files are read.
import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const SOURCES = [
	"apps/web/src",
	"apps/desktop/src",
	"packages/site/src",
	"packages/ui/src",
];

/** Not cards: each one was looked at. */
const NOT_CARDS = new Set([
	"apps/web/src/components/birthday/birthday-gift-note.tsx",
	"apps/web/src/components/events/event-tags-input.tsx",
	"apps/web/src/components/flair/look-tiles.tsx",
	"apps/web/src/components/inventory/equip-target.tsx",
	"apps/web/src/components/inventory/loadout-slot-tile.tsx",
	"apps/web/src/components/market/live-trade/preview-controls.tsx",
	"apps/web/src/components/servers/admin/rcon/suggestion-list.tsx",
	"apps/web/src/components/support/invoice-document.tsx",
	"packages/site/src/components/commerce/recipient-picker.tsx",
	"packages/site/src/components/core/mention-picker/use-mention-picker.tsx",
	"packages/ui/src/components/chart.tsx",
]);

const TSX_RE = /(?<!\.test)\.tsx$/;
const CSS_RE = /\.css$/;
const STRING_RE = /"([^"\n]*)"|`([^`]*)`/g;
const SPACE_RE = /\s+/;
const ROUNDED_RE = /^rounded-(lg|xl|2xl|3xl|\[1\dpx\])$/;
const GREY_RING_RE = /^ring-(border|foreground\/10)(\/\d+)?$/;

function sources(dir: string, kind: RegExp): string[] {
	if (!existsSync(dir)) {
		return [];
	}
	return readdirSync(dir, { encoding: "utf8", recursive: true })
		.filter((name) => kind.test(name))
		.map((name) => join(dir, name));
}

/** True for the classes of a card or panel that has a line around it. */
function isOutlinedCard(classes: string): boolean {
	const list = classes.split(SPACE_RE);
	if (!list.some((name) => ROUNDED_RE.test(name))) {
		return false;
	}
	// A chip or a field is a control, and controls keep their line.
	if (
		list.includes("inline-flex") ||
		list.includes("border-input") ||
		list.includes("border-transparent")
	) {
		return false;
	}
	return (
		list.includes("border") ||
		(list.includes("border-2") && list.includes("border-dashed")) ||
		(list.includes("bg-card") && list.some((name) => GREY_RING_RE.test(name)))
	);
}

test("the check tells an outlined card from a control", () => {
	expect(isOutlinedCard("rounded-xl border bg-card p-4")).toBe(true);
	expect(isOutlinedCard("rounded-xl bg-card p-4 ring-1 ring-border")).toBe(
		true
	);
	expect(isOutlinedCard("rounded-xl bg-card p-4 ring-1 ring-primary")).toBe(
		false
	);
	expect(isOutlinedCard("inline-flex h-8 rounded-lg border px-2")).toBe(false);
	expect(isOutlinedCard("divide-y rounded-lg bg-tint")).toBe(false);
});

/** `file:line` of each outlined card in one source file. */
function outlinedIn(path: string): string[] {
	const file = relative(ROOT, path).replaceAll("\\", "/");
	if (NOT_CARDS.has(file)) {
		return [];
	}
	const text = readFileSync(path, "utf8");
	const found: string[] = [];
	for (const match of text.matchAll(STRING_RE)) {
		if (isOutlinedCard(match[1] ?? match[2] ?? "")) {
			const line = text.slice(0, match.index).split("\n").length;
			found.push(`${file}:${line}`);
		}
	}
	return found;
}

test("no card or panel has an outline", () => {
	const files = SOURCES.flatMap((dir) => sources(join(ROOT, dir), TSX_RE));
	expect(files.length).toBeGreaterThan(100);
	expect(files.flatMap(outlinedIn)).toEqual([]);
});

const COMMA_RE = /,(?![^(]*\))/;
const BLOCK_RE = /([{};])/;
const COMMENT_RE = /\/\*[\s\S]*?\*\//g;
const NOT_NEWLINE_RE = /[^\n]/g;
const DECLARATION_RE = /^([\w-]+)\s*:\s*([\s\S]+)$/;
const SIZE_RE = /([\d.]+)(rem|px)/g;
const LINE_RE = /^(border|outline)$/;
const NO_LINE_RE = /^(0|none|transparent)\b/;
const SHADOW_LINE_RE = /(^|[\s,])0 0 0 [12](\.\d+)?px/;
/** The site's line colours: the border, or a see-through black or white. */
const GREY_RE =
	/var\(--(border|input|foreground)\b|(oklch\([01] 0 0|rgba?\((255[ ,]+255[ ,]+255|0[ ,]+0[ ,]+0)) *[/,]/;

/** True for corners as round as a card's: from 0.5rem, but not a pill. */
function isCardRadius(value: string): boolean {
	if (value.includes("var(--radius")) {
		return true;
	}
	const sizes = [...value.matchAll(SIZE_RE)].map(
		([, size, unit]) => Number(size) * (unit === "rem" ? 16 : 1)
	);
	const largest = Math.max(0, ...sizes);
	return largest >= 8 && largest < 100;
}

/** True for a grey line around the whole box. */
function isGreyLine(name: string, value: string): boolean {
	if (name === "box-shadow") {
		// Each shadow alone: a grey drop shadow beside a coloured ring is fine.
		return value
			.split(COMMA_RE)
			.some((part) => SHADOW_LINE_RE.test(part) && GREY_RE.test(part));
	}
	return LINE_RE.test(name) && !NO_LINE_RE.test(value) && GREY_RE.test(value);
}

/** The lines of a stylesheet where a rule draws an outlined card. */
function outlinedRules(css: string): number[] {
	const text = css.replace(COMMENT_RE, (comment) =>
		comment.replace(NOT_NEWLINE_RE, " ")
	);
	const found: number[] = [];
	const open: { grey: boolean; line: number; round: boolean }[] = [];
	let line = 1;
	for (const part of text.split(BLOCK_RE)) {
		const rule = open.at(-1);
		const declaration = DECLARATION_RE.exec(part.trim());
		if (rule && declaration) {
			const [, name = "", value = ""] = declaration;
			rule.grey ||= isGreyLine(name, value);
			rule.round ||= name === "border-radius" && isCardRadius(value);
		}
		line += part.split("\n").length - 1;
		if (part === "{") {
			open.push({ grey: false, line, round: false });
		} else if (part === "}") {
			const done = open.pop();
			if (done?.grey && done.round) {
				found.push(done.line);
			}
		}
	}
	return found;
}

test("the check tells an outlined card from a control in a stylesheet", () => {
	const lines = (body: string) => outlinedRules(`.a {\n${body}\n}`);
	const round = "border-radius: 1.75rem;";
	expect(lines(`border: 1px solid var(--border); ${round}`)).toEqual([1]);
	expect(lines(`border: 1px solid rgb(255 255 255 / 0.08); ${round}`)).toEqual([
		1,
	]);
	expect(
		lines(`box-shadow: inset 0 0 0 1px oklch(1 0 0 / 0.08); ${round}`)
	).toEqual([1]);
	expect(
		outlinedRules(
			`@layer a {\n/* { */\n.b {\n${round}\nborder: 1px solid var(--border);\n}\n}`
		)
	).toEqual([3]);
	// A fill alone, a pill, a sharp stamp, a line on one side, a coloured ring.
	expect(lines(`background: var(--card); ${round}`)).toEqual([]);
	expect(
		lines("border: 1px solid var(--border); border-radius: 9999px;")
	).toEqual([]);
	expect(
		lines("border: 1px solid var(--border); border-radius: 0.25rem;")
	).toEqual([]);
	expect(lines(`border-right: 1px solid var(--border); ${round}`)).toEqual([]);
	expect(
		lines(
			`box-shadow: 0 0 0 2px var(--q), 0 1px 4px rgb(0 0 0 / 0.4); ${round}`
		)
	).toEqual([]);
});

test("no card or panel has an outline in a stylesheet", () => {
	const files = SOURCES.flatMap((dir) => sources(join(ROOT, dir), CSS_RE));
	expect(files.length).toBeGreaterThan(100);
	expect(
		files.flatMap((path) =>
			outlinedRules(readFileSync(path, "utf8")).map(
				(line) => `${relative(ROOT, path).replaceAll("\\", "/")}:${line}`
			)
		)
	).toEqual([]);
});

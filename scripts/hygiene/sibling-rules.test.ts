// No rule like `.list > * + *` or `h2 + *` (#1459): one that goes from any
// element to any element after it. The browser cannot tell which elements a new
// one touches, so it works out the styles of the whole page for every element
// that is put in, on every page that loads the sheet, whether or not the page
// has a `.list`. One such rule made each of them cost 160 ms instead of 2 ms on
// a long table.
//
// What to write instead:
// - `.list > :where(:not(:first-child))` for "all but the first";
// - a class, an attribute or a tag on the right side: `h2 + :is(p, ul)`;
// - `gap` on a flex or grid box.
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const SOURCES = [
	"apps/web/src",
	"apps/desktop/src",
	"packages/site/src",
	"packages/ui/src",
];
const SOURCE_RE = /\.(css|tsx?)$/;
const TEST_RE = /\.test\.tsx?$/;

const COMMENT = /\/\*[\s\S]*?\*\//g;
const SELECTOR = /[^{};]+(?=\{)/g;
const ATTRIBUTE = /\[[^\]]*\]/g;
const AROUND_MARK = /\s*([+~>,])\s*/g;
/** `*` or a tag (with states or not), `+` or `~`, then `*` or only a state. */
const ANY_TO_ANY =
	/(?:^|[\s>+~(,])(?:\*|[a-z][\w-]*|(?=:))(?::[\w-]+)*[+~](?:\*|:(?!is\())/;
/** The same in a Tailwind class: `[&>*+*]:mt-2`. */
const IN_CLASS = /\[&[^\]\s"'`]*[>_(,]\*_?[+~]_?\*[^\s"'`]*/g;

function anyToAny(css: string): string[] {
	return (css.replace(COMMENT, "").match(SELECTOR) ?? [])
		.map((selector) => selector.trim())
		.filter(
			(selector) =>
				!selector.startsWith("@") &&
				ANY_TO_ANY.test(
					selector.replace(ATTRIBUTE, "[]").replace(AROUND_MARK, "$1")
				)
		);
}

test("the check tells such a rule from a cheap one", () => {
	for (const costly of [
		".list > * + *",
		".list > * + *::before",
		".prose :where(h2 + *)",
		".list > * ~ :not(.b)",
	]) {
		expect(anyToAny(`${costly} { top: 0; }`), costly).toEqual([costly]);
	}
	for (const cheap of [
		".list > :where(:not(:first-child))",
		".banner ~ *",
		"[data-a] ~ * [data-b]",
		"h2 + :is(p, ul)",
		"svg ~ .title",
		"img:has(~ canvas, ~ * canvas)",
		"@media (width > 3rem)",
	]) {
		expect(anyToAny(`${cheap} { top: calc(1px + 2px); }`), cheap).toEqual([]);
	}
	expect('className="[&>*+*]:mt-2 [&>a]:p-1"'.match(IN_CLASS)).toEqual([
		"[&>*+*]:mt-2",
	]);
});

test("no rule goes from any element to any element after it", () => {
	const found = SOURCES.flatMap((source) =>
		readdirSync(join(ROOT, source), { encoding: "utf8", recursive: true })
			.filter((name) => SOURCE_RE.test(name) && !TEST_RE.test(name))
			.flatMap((name) => {
				const path = join(ROOT, source, name);
				const text = readFileSync(path, "utf8");
				const file = relative(ROOT, path).replaceAll("\\", "/");
				const rules = name.endsWith(".css")
					? anyToAny(text)
					: (text.match(IN_CLASS) ?? []);
				return rules.map((rule) => `${file}: ${rule}`);
			})
	);
	// The top of this file says what to write instead.
	expect(found).toEqual([]);
});

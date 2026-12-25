// No rule that goes to any element after another one (#1459): `h2 + *`,
// `.list > * + *`, `[data-slot="a"] ~ * [data-slot="b"]`. The browser cannot
// tell which elements that touches, so it works out the styles of the whole
// page each time an element like the left one comes or goes, or one beside it,
// on every page that loads the sheet. It looks at the name of an attribute, not
// its value, so `[data-slot="a"]` stands for everything with a `data-slot`.
// Each of these rules made one more element cost 140 to 160 ms instead of 2 to
// 12 ms on a long table.
//
// What to write instead:
// - `.list > :where(:not(:first-child))` for "all but the first";
// - a class, an attribute or a tag on the right side: `h2 + :is(p, ul)`,
//   `.banner ~ .banner-effect`;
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
/** Any left side, then `+` or `~` and `*`: the left side is the first group. */
const TO_ANY = /([^\s>+~(,]+)[+~]\*/g;
/** Left sides of which a page has one or two, that no other rule can name. */
const RARE = new Set([".motion-tabs-indicator"]);
/** The same in a Tailwind class: `[&>*+*]:mt-2`, `[[data-a=b]~*_&]:flex`. */
const IN_CLASS = /\[(?=[^\s"`]*&)[^\s"`]*[+~]_?\*[^\s"`]*/g;

function goesToAny(selector: string): boolean {
	const plain = selector.replace(ATTRIBUTE, "[]").replace(AROUND_MARK, "$1");
	return (
		ANY_TO_ANY.test(plain) ||
		[...plain.matchAll(TO_ANY)].some(([, left]) => !RARE.has(left ?? ""))
	);
}

function costlyRules(css: string): string[] {
	return (css.replace(COMMENT, "").match(SELECTOR) ?? [])
		.map((selector) => selector.trim())
		.filter((selector) => !selector.startsWith("@") && goesToAny(selector));
}

test("the check tells such a rule from a cheap one", () => {
	for (const costly of [
		".list > * + *",
		".list > * + *::before",
		".prose :where(h2 + *)",
		".list > * ~ :not(.b)",
		".banner ~ *",
		'[data-slot="a"] ~ * [data-slot="b"]',
		'.list > [data-slot="a"]\n\t~ *\n\t[data-slot="b"]::after',
	]) {
		expect(costlyRules(`${costly} { top: 0; }`), costly).toEqual([costly]);
	}
	for (const cheap of [
		".list > :where(:not(:first-child))",
		".banner ~ .banner-effect",
		".list > .motion-tabs-indicator ~ * [data-slot]",
		"h2 + :is(p, ul)",
		"svg ~ .title",
		"img:has(~ canvas, ~ * canvas)",
		"@media (width > 3rem)",
	]) {
		const rules = costlyRules(`${cheap} { top: calc(1px + 2px); }`);
		expect(rules, cheap).toEqual([]);
	}
	expect(
		'"[&>*+*]:mt-2 [&>a]:p-1 [[data-a=b]~*_&]:flex"'.match(IN_CLASS)
	).toEqual(["[&>*+*]:mt-2", "[[data-a=b]~*_&]:flex"]);
});

test("no rule goes to any element after another one", () => {
	const found = SOURCES.flatMap((source) =>
		readdirSync(join(ROOT, source), { encoding: "utf8", recursive: true })
			.filter((name) => SOURCE_RE.test(name) && !TEST_RE.test(name))
			.flatMap((name) => {
				const path = join(ROOT, source, name);
				const text = readFileSync(path, "utf8");
				const file = relative(ROOT, path).replaceAll("\\", "/");
				const rules = name.endsWith(".css")
					? costlyRules(text)
					: (text.match(IN_CLASS) ?? []);
				return rules.map((rule) => `${file}: ${rule}`);
			})
	);
	// The top of this file says what to write instead.
	expect(found).toEqual([]);
});

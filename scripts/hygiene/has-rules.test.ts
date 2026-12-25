// No new `:has()` rule that styles something below or beside the element it
// looks at (#2004): each one makes every element that is added to a page cost
// more, up to 100 ms on a long feed. has-rules.ts finds them, in style sheets
// and in Tailwind classes (`group-has-*`, `has-[..]:[&>..]`).
//
// What to write instead of `.card:has(.badge) .title { color: red }`:
// - put a class or `data-` attribute on the card where the badge is drawn;
// - or let the card pass the answer down: `.card:has(.badge) { --title: red }`
//   and `.title { color: var(--title, inherit) }`;
// - or look from the title itself: `.badge ~ .title`, `.title:has(~ .badge)`.
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { costlyClasses, costlyRules, stylesElsewhere } from "./has-rules.ts";

const ROOT = join(import.meta.dir, "..", "..");
const SOURCES = [
	"apps/web/src",
	"apps/desktop/src",
	"packages/site/src",
	"packages/ui/src",
];
const SOURCE_RE = /\.(css|tsx?)$/;
const TEST_RE = /\.test\.tsx?$/;

const LABEL_FOCUS = "group-has-[:focus-visible]/field-label";
const PODIUM = ".podium-place:has(:where(.podium-figure:hover))";
const DOCK =
	".rail-room:is([data-nav-dock]:not([data-full-width], [data-quiet]) *):not( :has(~ [data-shell] [data-shell-wide]) )";
const BACK = "[[data-arcade-back]:has(~[data-page-flush])_&]";
const EDITOR = "group-has-[[aria-expanded=true]]/editor";

/** Each one was looked at: a small box, and it ends at one class. */
const ALLOWED: { file: string; rules: string[]; why: string }[] = [
	{
		file: "apps/desktop/src/components/downloads-items.css",
		rules: [".dl-card:not([data-big]):has([data-icon-only]) .dl-txt"],
		why: "one small card of the desktop app, which has no feed",
	},
	{
		file: "apps/desktop/src/components/play-menu.tsx",
		rules: [
			"group-has-checked:bg-brand",
			"group-has-checked:text-brand-foreground",
		],
		why: "one row of a menu of the desktop app",
	},
	{
		file: "apps/web/src/components/arcade/arcade-back.tsx",
		rules: [
			`${BACK}:bg-background/90`,
			`${BACK}:shadow-sm`,
			`md:${BACK}:min-h-8`,
		],
		why: "the back link of a game page: the box holds only the link",
	},
	{
		file: "apps/web/src/components/forum/markdown-editor.tsx",
		rules: [
			`${EDITOR}:grid-rows-[1fr]`,
			`${EDITOR}:flex`,
			`${EDITOR}:opacity-100`,
		],
		why: "the toolbar of one editor",
	},
	{
		file: "apps/web/src/legal.css",
		rules: [
			"body:has([data-legal-doc]) > :not(:has([data-legal-doc]))",
			'body:has([data-legal-doc]) [data-slot="sidebar-wrapper"] > :not([data-shell])',
			"body:has([data-legal-doc]) [data-shell] > :not(.shell-column)",
			"body:has([data-legal-doc]) .shell-column > :not(main)",
			"body:has([data-legal-doc]) [data-shell]",
			"body:has([data-legal-doc]) main",
		],
		why: "print only: the browser does not read them on a screen",
	},
	{
		file: "apps/web/src/podium-box.css",
		rules: [`${PODIUM} .podium-figure`, `${PODIUM} .podium-shadow`],
		why: "one place of a podium",
	},
	{
		file: "apps/web/src/podium-motion.css",
		rules: [
			`${PODIUM} .podium-figure`,
			`${PODIUM} .podium-shadow`,
			`[data-quiet] ${PODIUM} .podium-figure`,
			`[data-quiet] ${PODIUM} .podium-shadow`,
		],
		why: "one place of a podium",
	},
	{
		file: "apps/web/src/rail.css",
		rules: [
			".rail-room:has(:focus-visible) ~ .rail-balance",
			".rail-room:has([data-popup-open]) ~ .rail-balance",
			'.rail-room:has(> .rail[data-pinned="true"]) ~ .rail-balance',
			".rail-room:has(> .rail[data-kept-open]) ~ .rail-balance",
			".rail-room:has(> .rail[data-customise]) ~ .rail-balance",
			".rail-room:not(:has(> .rail[data-kept-open])):has( [data-rail-menu][data-popup-open] ) ~ .rail-balance",
			".rail:has(:focus-visible) .rail-scroll",
			".rail:has([data-popup-open]) .rail-scroll",
		],
		why: "they look inside the rail, never at the page beside it",
	},
	{
		file: "apps/web/src/site-looks.css",
		rules: [
			`${DOCK} { .rail`,
			`${DOCK} { .rail:not(:has([data-rail-menu][data-popup-open]))`,
		],
		why: "only with the menu beside the page, and only the rail is in the box",
	},
	{
		file: "packages/ui/src/components/checkbox.tsx",
		rules: [
			`${LABEL_FOCUS}:not-data-checked:border-foreground/50`,
			"group-has-disabled/field:opacity-50",
			`${LABEL_FOCUS}:ring-0`,
			`${LABEL_FOCUS}:data-checked:border-primary`,
		],
		why: "one field of a form",
	},
	{
		file: "packages/ui/src/components/field.tsx",
		rules: ["group-has-data-horizontal/field:text-balance"],
		why: "one field of a form",
	},
	{
		file: "packages/ui/src/components/radio-group.tsx",
		rules: [
			`${LABEL_FOCUS}:not-data-checked:border-foreground/50`,
			`${LABEL_FOCUS}:ring-0`,
			`${LABEL_FOCUS}:data-checked:border-primary`,
		],
		why: "one field of a form",
	},
	{
		file: "packages/ui/src/components/switch.tsx",
		rules: [`${LABEL_FOCUS}:ring-0`],
		why: "one field of a form",
	},
];

test("the check tells a costly selector from a cheap one", () => {
	for (const costly of [
		".card:has(.badge) .title",
		".card:has(.badge) > svg",
		".card:has(> .badge) ~ .next",
		".card:not(:has(.badge)) .title",
		":root:not(:is(.a, .b:has(.c))) .title",
		'[data-slot="a"]:has(> [data-slot="b"]) [data-slot="c"]::after',
	]) {
		expect(stylesElsewhere(costly), costly).toBe(true);
	}
	for (const cheap of [
		".card:has(.badge)",
		".list .card:has(> .badge .dot)::after",
		".card .title:not(:has(~ .badge))",
		".card .title",
		'.card:has([title="a b"])',
	]) {
		expect(stylesElsewhere(cheap), cheap).toBe(false);
	}
});

test("the check reads nested rules, lists and comments", () => {
	expect(
		costlyRules(`
			/* .a:has(.b) .c {} */
			@media (width < 48rem) {
				.a:has(.b) { color: red; .c { color: blue; } &:hover { top: 0; } }
			}
			.d, .e:has(.f) > .g { content: "} .h:has(.i) .j {"; }
		`)
	).toEqual([".a:has(.b) { .c", ".e:has(.f) > .g"]);
});

test("the check reads Tailwind classes", () => {
	const costly = [
		"group-has-[>svg]/alert:col-start-2",
		"md:peer-has-checked:block",
		"has-[>svg]:[&>input]:pt-3",
		"max-md:[:root:has([data-float])_&]:mb-14",
	];
	expect(
		costlyClasses(
			`className="flex has-[>svg]:pt-3 *:has-[>svg]:p-1 [&>input:has(~svg)]:p-2 ${costly.join(" ")}"`
		)
	).toEqual(costly);
});

test("no rule with :has() styles another element than the one it looks at", () => {
	const found = SOURCES.flatMap((source) =>
		readdirSync(join(ROOT, source), { encoding: "utf8", recursive: true })
			.filter((name) => SOURCE_RE.test(name) && !TEST_RE.test(name))
			.flatMap((name) => {
				const path = join(ROOT, source, name);
				const text = readFileSync(path, "utf8");
				if (!text.includes("has")) {
					return [];
				}
				const file = relative(ROOT, path).replaceAll("\\", "/");
				const costly = name.endsWith(".css") ? costlyRules : costlyClasses;
				return costly(text).map((rule) => `${file}: ${rule}`);
			})
	);
	const allowed = ALLOWED.flatMap(({ file, rules }) =>
		rules.map((rule) => `${file}: ${rule}`)
	);
	// New ones: the top of this file says what to write instead.
	expect(found.filter((one) => !allowed.includes(one))).toEqual([]);
	// And a rule that is gone leaves the list, so that it cannot come back.
	expect(allowed.filter((one) => !found.includes(one))).toEqual([]);
});

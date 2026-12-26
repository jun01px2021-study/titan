import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

/*
 * Low performance mode (#1646). Every effect asks one place whether it may
 * move: lib/a11y.ts (`prefersReducedMotion`, `isLite`) or hooks/use-lite.ts
 * (`useLite`, `useStill3d`). A new effect or 3D view that doesn't is found
 * here. In CSS, what a reduced-motion rule hides is hidden in lite.css too.
 */
const ROOT = join(import.meta.dir, "../../../..");
const COMMENT = /\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm;
const CODE = /\.tsx?$/;
const NOT_CODE = /\.(test|d)\.tsx?$/;

function readAll(dirs: string[], wanted: (file: string) => boolean) {
	return new Map(
		dirs
			.flatMap((dir) =>
				readdirSync(join(ROOT, dir), { recursive: true }).map(
					(file) => `${dir}/${String(file).replaceAll("\\", "/")}`
				)
			)
			.filter(wanted)
			.map((file) => [
				file,
				readFileSync(join(ROOT, file), "utf8").replace(COMMENT, ""),
			])
	);
}
const code = readAll(
	["apps/desktop/src", "apps/web/src", "packages/site/src"],
	(file) => CODE.test(file) && !NOT_CODE.test(file)
);
const stylesOf = (app: string) =>
	readAll([`${app}/src`], (file) => file.endsWith(".css"));

const ASKS_THE_BROWSER = /prefers-reduced-motion/;
const STARTS_3D =
	/<MercStageView\b|\bcreate(?:Merc|Play)Stage\(|\bWebGLRenderer\(|getContext\(\s*["']webgl|import\("@hype\/tf-stage"\)/;
const QUIET_PRESENT =
	/\[data-quiet\] \.adv-stage \.pr-unwrap \*,[^}]*animation: none !important/;
const GATE = /\buse(?:Still3d|Lite)\(|\bisLite\(|\bprefersReducedMotion\(/;

/** Files that draw 3D for the one file that decides whether it may start. */
const DECIDED_IN: Record<string, string> = {
	"apps/web/src/components/arcade/farm/defence/defence-3d-world.ts":
		"apps/web/src/components/arcade/farm/defence/use-defence-3d.ts",
	"apps/web/src/components/arcade/farm/farm-3d-world.ts":
		"apps/web/src/components/arcade/farm/farm-3d.tsx",
	"apps/web/src/components/arcade/sleigh/sleigh-3d-world.ts":
		"apps/web/src/components/arcade/sleigh/use-sleigh-stage.ts",
	"apps/web/src/components/casino/safe-3d/stage.ts":
		"apps/web/src/components/casino/safe-3d/safe-3d.tsx",
	"apps/web/src/components/merchants/merchant-stage.tsx":
		"apps/web/src/components/merchants/merchant-scene.tsx",
	"apps/web/src/components/pets/egg-3d/egg-scene.ts":
		"apps/web/src/components/pets/egg-3d/egg-stage.tsx",
	"apps/web/src/components/tf2/loadouts/portraits.ts":
		"apps/web/src/components/tf2/loadouts/loadout-face.tsx",
	"apps/web/src/components/tf2-scene/merc/merc-world.ts":
		"apps/web/src/components/tf2-scene/merc/use-merc-world.ts",
	// wall-scene.tsx asks canRun3d there.
	"apps/web/src/components/tf2-scene/wall/wall-world.ts":
		"apps/web/src/components/tf2-scene/merc/use-merc-world.ts",
	"apps/web/src/components/worn-look/engine-shared.ts":
		"apps/web/src/components/worn-look/worn-look-3d.tsx",
	"apps/web/src/components/xmas/gift-3d/gift-scene.ts":
		"apps/web/src/components/xmas/gift-3d/gift-3d.tsx",
	"packages/site/src/components/badges-3d/badge-stage.ts":
		"packages/site/src/components/badges-3d/badge-3d.tsx",
	"packages/site/src/components/streaks/flame-gpu.ts":
		"packages/site/src/components/streaks/flame-renderer.ts",
	// An avatar's effect and its film; the backdrop of an item asks by itself.
	"packages/site/src/components/worn-look/fx-frame.ts":
		"packages/site/src/components/flair/use-avatar-motion.ts",
};
/** 3D that a player opens on purpose, or that isn't a view at all. */
const ON_PURPOSE = [
	// The Climb: the 3D is the game.
	"apps/web/src/components/arcade/climb/use-climb.ts",
	// The item viewer opens with its Inspect button (#2037).
	"apps/web/src/components/items/inspect/tf2-stage.tsx",
	// The group photo opens with a button of its own.
	"apps/web/src/components/thanks/group-world.ts",
	// The view itself; every file that shows it is checked.
	"apps/web/src/components/tf2/merc-stage-view.tsx",
	// Asks for the name of the graphics card.
	"packages/site/src/lib/watch-speed.ts",
];

const REDUCED = /@media \(prefers-reduced-motion: reduce\)\s*\{/g;
const RULE = /([^{}]+)\{([^{}]*)\}/g;
const HIDES = /display:\s*none/;
const SPACE = /\s+/g;

/** Selectors that a reduced-motion block of this stylesheet hides. */
function hiddenIn(css: string): string[] {
	const hidden: string[] = [];
	for (const block of css.matchAll(REDUCED)) {
		const start = block.index + block[0].length;
		let depth = 1;
		let end = start;
		while (depth > 0 && end < css.length) {
			if (css[end] === "{") {
				depth += 1;
			} else if (css[end] === "}") {
				depth -= 1;
			}
			end += 1;
		}
		for (const [, selectors, body] of css
			.slice(start, end - 1)
			.matchAll(RULE)) {
			if (HIDES.test(body ?? "")) {
				hidden.push(
					...(selectors ?? "")
						.split(",")
						.map((one) => one.replace(SPACE, " ").trim())
				);
			}
		}
	}
	return hidden;
}

describe("low performance mode", () => {
	test("effects ask lib/a11y.ts, not the browser", () => {
		const own = [...code]
			.filter(([, text]) => ASKS_THE_BROWSER.test(text))
			.map(([file]) => file);
		expect(code.size).toBeGreaterThan(1000);
		expect(own).toEqual(["packages/site/src/lib/a11y.ts"]);
	});

	test("every 3D view waits for the mode", () => {
		const loose = [...code]
			.filter(
				([file, text]) =>
					STARTS_3D.test(text) &&
					!GATE.test(text) &&
					!GATE.test(code.get(DECIDED_IN[file] ?? "") ?? "") &&
					!ON_PURPOSE.includes(file)
			)
			.map(([file]) => file);
		expect(loose).toEqual([]);
	});

	// Every <Link> in view loads its page ahead. Next has no switch for that, so
	// patches/next@*.patch adds one; a new Next version needs the patch again.
	test.each(["dist/client", "dist/esm/client"])(
		"links load no page ahead (next/%s)",
		(build) => {
			const next = dirname(
				createRequire(import.meta.url).resolve("next/package.json")
			);
			const links = readFileSync(
				join(next, build, "components/links.js"),
				"utf8"
			);
			expect(links.split('hasAttribute("data-lite")')).toHaveLength(3);
		}
	);

	// Secret Santa's gift went straight to the summary: nobody saw it open.
	test("a gift the player opens still plays", () => {
		const lite = readFileSync(
			join(ROOT, "packages/ui/src/styles/lite.css"),
			"utf8"
		);
		expect(lite).toContain(":not(:where([data-lite-plays]");
		for (const file of [
			"components/secret-santa/opening-stage.tsx",
			"components/xmas/advent/reveal.tsx",
		]) {
			const text = code.get(`apps/web/src/${file}`);
			expect(text).toContain("data-lite-plays=");
			expect(text).not.toContain("prefersReducedMotion");
		}
	});

	test("the quiet look opens the drawn Advent present at once", () => {
		const present = readFileSync(
			join(ROOT, "apps/web/src/components/xmas/advent/presents.css"),
			"utf8"
		);
		expect(present).toMatch(QUIET_PRESENT);
	});

	test("the lists above name files that exist", () => {
		const gone = [...Object.keys(DECIDED_IN), ...ON_PURPOSE].filter(
			(file) => !existsSync(join(ROOT, file))
		);
		expect(gone).toEqual([]);
	});

	test.each([
		["apps/web", ".confetti"],
		["apps/desktop", ".ln-season"],
	])("what reduced motion hides in %s, its lite.css hides", (app, one) => {
		const styles = stylesOf(app);
		const lite = (styles.get(`${app}/src/lite.css`) ?? "").replace(SPACE, " ");
		const hidden = [...styles.values()].flatMap(hiddenIn);
		expect(hidden).toContain(one);
		expect(
			hidden.filter(
				(selector) => !lite.includes(`:root[data-lite] ${selector}`)
			)
		).toEqual([]);
	});
});

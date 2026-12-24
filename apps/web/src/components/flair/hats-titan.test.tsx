import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import {
	TITAN_BIRTHDAY_FLAIR,
	TITAN_HAT_YEARS,
	titanHatId,
} from "@hype/contracts/flair-titan-birthday";
import { renderToStaticMarkup } from "react-dom/server";

import { HatArt } from "@/components/flair/hat-art";
import { TITAN_HAT_SHAPES } from "@/components/flair/hats-titan";
import { readStylesheet } from "@/lib/read-stylesheet";

const read = (file: string) =>
	readStylesheet(join(import.meta.dir, "..", "..", file));
const css = read("flair-titan-birthday.css");
const KEYFRAMES_RE = /@keyframes\s+([\w-]+)/g;

describe("Titan birthday hats", () => {
	test("keyframe names are their own (a shared name would restyle other flair)", () => {
		const names = (text: string) =>
			[...text.matchAll(KEYFRAMES_RE)].map((m) => m[1]);
		const others = new Set(
			[
				"rail.css",
				"site-looks.css",
				"item-frame.css",
				"like-heart.css",
				"site-alert.css",
				"seasonal.css",
				"plus-titan.css",
				"micro.css",
				"flair.css",
				"flair-hats.css",
				"flair-birthday.css",
				"flair-warpaints.css",
				"flair-effects.css",
				"level-badges.css",
				// flair-hats.css brings this sheet in: count it only once
			].flatMap((file) => names(read(file).replace(css, "")))
		);
		const mine = names(css);
		expect(mine.length).toBeGreaterThan(0);
		expect(mine.filter((n) => others.has(n))).toEqual([]);
	});

	test("every year has its own drawing and its own colours", () => {
		const drawings = TITAN_HAT_YEARS.map((year) =>
			renderToStaticMarkup(<HatArt id={titanHatId(year)} />)
		);
		for (const [i, year] of TITAN_HAT_YEARS.entries()) {
			expect(drawings[i]).toContain(`flair-hat--titan-${year}`);
			expect(css).toContain(`.flair-hat--titan-${year} {`);
		}
		const bodies = drawings.map((d) => d.replace(/class="[^"]*"/g, ""));
		expect(new Set(bodies).size).toBe(bodies.length);
	});

	test("every hat carries Titan's own mark (the brand file, not a redraw)", () => {
		for (const year of TITAN_HAT_YEARS) {
			const svg = renderToStaticMarkup(<HatArt id={titanHatId(year)} />);
			expect(svg).toContain('viewBox="170 28 740 1008"');
		}
	});

	test("drawings and catalogue match one to one", () => {
		expect(Object.keys(TITAN_HAT_SHAPES).sort()).toEqual(
			TITAN_HAT_YEARS.map((y) => `titan-${y}`).sort()
		);
	});

	test("animated hats have moving parts; still ones have none", () => {
		for (const item of TITAN_BIRTHDAY_FLAIR) {
			const svg = renderToStaticMarkup(<HatArt id={item.id} />);
			expect(svg.includes("flair-part")).toBe(item.animated);
			expect(svg.includes("flair-anim")).toBe(item.animated);
		}
	});
});

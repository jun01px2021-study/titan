import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import {
	SLEIGH_HAT_FLAIR,
	SLEIGH_HAT_YEARS,
} from "@hype/contracts/flair-sleigh";
import { renderToStaticMarkup } from "react-dom/server";

import { HatArt } from "@/components/flair/hat-art";
import { SLEIGH_HAT_SHAPES } from "@/components/flair/hats-sleigh";
import { readStylesheet } from "@/lib/read-stylesheet";

const css = readStylesheet(
	join(import.meta.dir, "..", "..", "flair-sleigh.css")
);

describe("the Sleigh Pilot Cap", () => {
	test("drawings and catalogue match one to one", () => {
		expect(Object.keys(SLEIGH_HAT_SHAPES)).toEqual(
			SLEIGH_HAT_YEARS.map((year) => `sleigh-${year}`)
		);
	});

	test("every year is written on its own cap", () => {
		for (const [i, item] of SLEIGH_HAT_FLAIR.entries()) {
			const svg = renderToStaticMarkup(<HatArt id={item.id} />);
			expect(svg).toContain(`>${SLEIGH_HAT_YEARS[i]}</text>`);
			expect(svg).toContain(`flair-hat--sleigh-${SLEIGH_HAT_YEARS[i]}`);
		}
	});

	test("it is coloured and it moves", () => {
		expect(css).toContain('[class*="flair-hat--sleigh-"] {');
		expect(css).toContain("@keyframes flair-sleigh-nose");
		for (const item of SLEIGH_HAT_FLAIR) {
			const svg = renderToStaticMarkup(<HatArt id={item.id} />);
			expect(svg.includes("flair-part")).toBe(item.animated);
			expect(svg.includes("flair-anim")).toBe(item.animated);
		}
	});
});

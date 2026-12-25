import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { OptionRow } from "./option-row";

describe("an option of a dropdown (#2008)", () => {
	test("shows its picture in front of its name, loaded when near", () => {
		const html = renderToStaticMarkup(
			<OptionRow
				mark={{ picture: "/art/unusual/13.webp" }}
				name="Burning Flames"
				note="Hats"
			/>
		);
		const at = ["/art/unusual/13.webp", "Burning Flames", "Hats"].map((part) =>
			html.indexOf(part)
		);
		expect(at.every((place) => place >= 0)).toBe(true);
		expect(at).toEqual([...at].sort((a, b) => a - b));
		expect(html).toContain('loading="lazy"');
		// The name says it: a screen reader hears nothing for the picture.
		expect(html).toContain('alt=""');
	});

	test("shows a dot in its colour, and an empty ring for any", () => {
		const dot = renderToStaticMarkup(
			<OptionRow mark={{ color: "#8650AC" }} name="Unusual" />
		);
		expect(dot).toContain("background-color:#8650AC");
		expect(dot).toContain("Unusual");
		const ring = renderToStaticMarkup(
			<OptionRow mark={{ color: null }} name="Any quality" />
		);
		expect(ring).toContain('data-slot="option-dot"');
		expect(ring).not.toContain("background-color");
	});

	test("without a mark is its name alone", () => {
		const html = renderToStaticMarkup(<OptionRow name="Any effect" />);
		expect(html).not.toContain("data-slot");
		expect(html).not.toContain("<img");
		expect(html).toContain("Any effect");
	});
});

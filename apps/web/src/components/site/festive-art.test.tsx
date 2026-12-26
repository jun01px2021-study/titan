/// <reference types="bun" />
// The quiet look hides everything marked data-season-decor (seasonal.css): the
// gift box and the calendar go, The Hunt's picture stays all year (#2280).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";

import { CalendarArt, HuntArt, PresentArt } from "./festive-art";

const MARK = "data-season-decor";

test("only the festive pictures leave with the season", () => {
	expect(renderToStaticMarkup(<PresentArt />)).toContain(MARK);
	expect(renderToStaticMarkup(<CalendarArt />)).toContain(MARK);
	expect(renderToStaticMarkup(<HuntArt />)).not.toContain(MARK);
});

test("their snow has a colour of its own in the light and the dark look", () => {
	for (const art of [<PresentArt key="gift" />, <CalendarArt key="days" />]) {
		const html = renderToStaticMarkup(art);
		expect(html).toContain("var(--season-art-snow)");
		expect(html).toContain("var(--season-art-snow-shade)");
		// The snow on cards is white: on a light page it cannot be seen.
		expect(html).not.toContain("--season-snow-cap");
	}
	const css = readFileSync(join(import.meta.dir, "../../seasonal.css"), "utf8");
	const [light = "", dark = ""] = css.split("html.dark[data-season");
	for (const look of [light, dark]) {
		expect(look).toContain("--season-art-snow:");
		expect(look).toContain("--season-art-snow-shade:");
	}
	expect(light).not.toContain("--season-art-snow: rgb(255 255 255");
});

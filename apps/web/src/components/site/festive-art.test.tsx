/// <reference types="bun" />
// The quiet look hides everything marked data-season-decor (seasonal.css): the
// gift box and the calendar go, The Hunt's picture stays all year (#2280).
import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { CalendarArt, HuntArt, PresentArt } from "./festive-art";

const MARK = "data-season-decor";

test("only the festive pictures leave with the season", () => {
	expect(renderToStaticMarkup(<PresentArt />)).toContain(MARK);
	expect(renderToStaticMarkup(<CalendarArt />)).toContain(MARK);
	expect(renderToStaticMarkup(<HuntArt />)).not.toContain(MARK);
});

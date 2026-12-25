// The fonts of designed names and themes load without hiding the page (#1459).
import { describe, expect, test } from "bun:test";

import { renderToStaticMarkup } from "react-dom/server";

import { addSheet, FontSheet } from "@/components/flair/font-sheet";

const HREF = "/fonts/theme/bangers.css";

describe("the sheet of a theme font", () => {
	test("is put in the head once, however many names use it", () => {
		const links: { href?: string; rel?: string }[] = [];
		const page = {
			createElement: () => ({}),
			head: { append: (link: (typeof links)[number]) => links.push(link) },
		} as unknown as Document;
		const have = new Set<string>();
		addSheet(HREF, have, page);
		addSheet(HREF, have, page);
		addSheet("/fonts/theme/caveat.css", have, page);
		expect(links).toEqual([
			{ href: HREF, rel: "stylesheet" },
			{ href: "/fonts/theme/caveat.css", rel: "stylesheet" },
		]);
	});

	test("is not a sheet React waits for", () => {
		const html = renderToStaticMarkup(<FontSheet href={HREF} />);
		expect(html).not.toContain("data-precedence");
		expect(html).not.toContain('rel="stylesheet"');
	});
});

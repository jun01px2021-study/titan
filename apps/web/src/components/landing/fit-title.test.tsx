import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { Chapter, visibleChapters } from "./chapters";
import { fittedSize, widestWord } from "./fit-title";

const LIMIT = /min\(1em, ([\d.]+)cqi\)/;

/** Pixels the widest word of `text` takes in a column `column` px wide. */
function widthIn(text: string, column: number): number {
	const share = Number(LIMIT.exec(fittedSize(text))?.[1]);
	return (share / 100) * column * widestWord(text);
}

describe("large headings keep their words whole (#1668)", () => {
	test("the widest word fits its column, whatever the word", () => {
		for (const title of ["Play", "Risk it", "Belong", "Mannmaxxxing", "WWWW"]) {
			for (const column of [240, 320, 569, 1100]) {
				expect(widthIn(title, column)).toBeLessThan(column);
			}
		}
	});

	test("only the widest word counts, not the line", () => {
		expect(fittedSize("Risk it")).toBe(fittedSize("Risk"));
		expect(widestWord("Belong")).toBeGreaterThanOrEqual(4.63);
	});

	test("every chapter's title is fitted and may not break in a word", () => {
		const chapters = visibleChapters(true);
		for (const { id, title } of chapters) {
			const html = renderToStaticMarkup(
				<Chapter chapters={chapters} id={id} lead="Lead">
					Body
				</Chapter>
			);
			expect(html).toContain(fittedSize(title));
			expect(html).toContain("wrap-normal");
		}
	});
});

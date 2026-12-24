// The marks of a run in the lists (#1983).
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { RunMarks } from "./mission-run-list";

describe("the marks of a run", () => {
	test("the record, a place and the player's own best", () => {
		const record = renderToStaticMarkup(<RunMarks personalBest rank={1} />);
		expect(record).toContain("World record");
		expect(record).toContain("Personal record");
		expect(record).not.toContain("#1");
		const fourth = renderToStaticMarkup(<RunMarks rank={4} />);
		expect(fourth).toContain("#4");
		expect(fourth).not.toContain("WR");
		expect(fourth).not.toContain("Personal record");
	});

	test("nothing for a run without a place", () => {
		expect(renderToStaticMarkup(<RunMarks />)).toBe("");
	});
});

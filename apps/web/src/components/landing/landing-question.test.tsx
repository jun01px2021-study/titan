import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";

import { LandingQuestion } from "./landing-question";

describe("a question of the landing page", () => {
	const html = renderToStaticMarkup(
		<LandingQuestion question="What are gems for?">
			They buy credits.
		</LandingQuestion>
	);

	test("starts shut, with its answer in the page for search and find", () => {
		expect(html).toContain('data-state="closed"');
		expect(html).not.toContain("data-closing");
		expect(html).not.toContain(" open");
		expect(html).toContain("They buy credits.");
	});

	test("moves on the shared springs, without an animation library", () => {
		expect(html).toContain("--spring-open");
		const source = readFileSync(
			new URL("./landing-question.tsx", import.meta.url),
			"utf8"
		);
		expect(source).not.toContain('from "motion');
	});
});

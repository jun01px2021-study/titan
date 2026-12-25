import { describe, expect, test } from "bun:test";

import { aboutWords, banReasonOf } from "./report-text";

describe("the reason a ban from a report starts with (#2066)", () => {
	test("says what the report is about", () => {
		const about = { id: "some name", type: "player" };
		expect(banReasonOf({ about, category: "Cheating" })).toBe("Cheating");
		expect(banReasonOf({ about: null, category: "Harrassment" })).toBe(
			"Harassment"
		);
		expect(
			banReasonOf({
				about: { id: "1", type: "forum_comment" },
				category: "Report Comment",
			})
		).toBe("Broke the rules with a forum reply");
	});

	test("never holds the typed name", () => {
		const about = { id: "some name", type: "player" };
		expect(aboutWords(about)).toBe("some name");
		expect(banReasonOf({ about, category: "Player Report" })).toBe(
			"Broke the rules"
		);
	});
});

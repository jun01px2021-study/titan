import { describe, expect, test } from "bun:test";

import { badgeText, placeText, rebirthText } from "./chat-prefixes";

const NONE = { color: "", text: "" };

describe("earned chat prefixes (#814)", () => {
	test("a season place in the colour of its title, none without a place", () => {
		expect(placeText({ rank: 1, season: 2 })).toEqual({
			color: "E7B53B",
			text: "#1 S2",
		});
		expect(placeText({ rank: 1234, season: 3 })).toEqual({
			color: "C8CBC2",
			text: "#1,234 S3",
		});
		expect(placeText({ rank: 0, season: 3 })).toEqual(NONE);
		expect(placeText(null)).toEqual(NONE);
	});

	test("the best season badge, of one kind the newest", () => {
		expect(
			badgeText([
				{ kind: "level50", label: "Season 3 level 50", season: 3 },
				{ kind: "top100", label: "Season 1 top 100", season: 1 },
				{ kind: "top100", label: "Season 2 top 100", season: 2 },
			]).text
		).toBe("Season 2 top 100");
		expect(badgeText([])).toEqual(NONE);
	});

	test("rebirths in the colour of their R mark", () => {
		expect(rebirthText(1)).toEqual({ color: "4B69FF", text: "R1" });
		expect(rebirthText(7)).toEqual({ color: "E4AE39", text: "R7" });
		expect(rebirthText(12)).toEqual({ color: "FF8C1A", text: "R12" });
		expect(rebirthText(0)).toEqual(NONE);
	});
});

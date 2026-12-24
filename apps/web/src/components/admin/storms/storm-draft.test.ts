import { describe, expect, test } from "bun:test";
import type { StormHour } from "@hype/contracts/overcharge-storm";

import {
	clockHours,
	draftNumber,
	draftOf,
	sameSettings,
	settingsOf,
} from "./storm-draft";

const SETTINGS = { enabled: true, gapMinutes: 30, minutes: 15, perDay: 4 };

describe("the typed settings", () => {
	test("go back to what was loaded", () => {
		const read = settingsOf(draftOf(SETTINGS));
		expect(read).toEqual(SETTINGS);
		expect(read && sameSettings(read, SETTINGS)).toBe(true);
		expect(sameSettings({ ...SETTINGS, perDay: 5 }, SETTINGS)).toBe(false);
	});

	test("a number outside its limits, or no number, is not saved", () => {
		expect(draftNumber("perDay", "0")).toBe(0);
		expect(draftNumber("perDay", "13")).toBeNull();
		expect(draftNumber("minutes", "4")).toBeNull();
		for (const text of ["", "1.5", "-3", "1e1", "ten"]) {
			expect(draftNumber("perDay", text)).toBeNull();
		}
		expect(settingsOf({ ...draftOf(SETTINGS), gapMinutes: "" })).toBeNull();
	});
});

describe("hours on the viewer's clock", () => {
	const hours: StormHour[] = Array.from({ length: 24 }, (_, hour) => ({
		hour,
		players: hour,
		quiet: hour < 12,
	}));

	test("start at midnight there", () => {
		const singapore = clockHours(hours, 480);
		expect(singapore).toHaveLength(24);
		expect(singapore[0]).toMatchObject({ hour: 16, starts: "00:00" });
		expect(clockHours(hours, -300)[0]).toMatchObject({
			hour: 5,
			starts: "00:00",
		});
	});

	test("keep the half hour of zones that have one", () => {
		expect(clockHours(hours, 330)[0]?.starts).toBe("00:30");
	});
});

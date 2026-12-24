import { describe, expect, test } from "bun:test";
import { sponsoredSetting } from "@hype/contracts/sponsored-server-panel";

import { changedSettings, standardText } from "./settings-model";

const saved = [
	{ name: "mp_timelimit", own: "60", standard: "30" },
	{ name: "sv_alltalk", own: null, standard: "0" },
];

describe("changedSettings", () => {
	test("sends only what differs from the saved value", () => {
		expect(
			changedSettings(saved, { mp_timelimit: "60", sv_alltalk: "1" })
		).toEqual({ ok: true, values: [{ name: "sv_alltalk", value: "1" }] });
		expect(changedSettings(saved, {})).toEqual({ ok: true, values: [] });
	});

	test("null goes back to the standard value", () => {
		expect(changedSettings(saved, { mp_timelimit: null })).toEqual({
			ok: true,
			values: [{ name: "mp_timelimit", value: null }],
		});
	});

	test("a value out of range cannot be saved", () => {
		expect(changedSettings(saved, { mp_timelimit: "9999" }).ok).toBe(false);
	});
});

test("standardText names the value a template gives", () => {
	const time = sponsoredSetting("mp_timelimit");
	const talk = sponsoredSetting("sv_alltalk");
	if (!(time && talk)) {
		throw new Error("settings are gone");
	}
	expect(standardText(time, "30")).toBe("Standard (30 minutes)");
	expect(standardText(talk, "0")).toBe("Standard (off)");
	expect(standardText(talk, null)).toBe("Standard");
});

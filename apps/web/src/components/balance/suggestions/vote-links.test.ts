import { expect, test } from "bun:test";

import {
	balanceListParam,
	decidedHref,
	episodeHref,
	listParams,
	overviewHref,
	suggestHref,
	votesHref,
	weaponHref,
} from "./vote-links";

test("an address names its list, except the first one", () => {
	expect(String(votesHref("x1000-pvp"))).toBe("/workshop/balance");
	expect(String(votesHref("ff2", "tf_weapon_bat"))).toBe(
		"/workshop/balance?list=ff2&weapon=tf_weapon_bat"
	);
	expect(String(suggestHref("x1000-pvp", "45"))).toBe(
		"/workshop/balance/new?weapon=45"
	);
	expect(String(decidedHref("ff2", "45"))).toBe(
		"/workshop/balance?list=ff2&weapon=45&view=decided"
	);
	expect(String(episodeHref("ma-subtitles", "10b"))).toBe(
		"/workshop/balance?list=ma-subtitles&episode=10b"
	);
	expect(String(suggestHref("ma-subtitles", "10b/t_1_1_97941"))).toBe(
		"/workshop/balance/new?list=ma-subtitles&weapon=10b%2Ft_1_1_97941"
	);
	expect(listParams("x1000-mvm")).toEqual({ list: "x1000-mvm" });
});

test("a list nobody knows is the first one", () => {
	expect(balanceListParam("x10")).toBe("x10");
	expect(balanceListParam("nope")).toBe("x1000-pvp");
	expect(balanceListParam(["ff2", "x10"])).toBe("x1000-pvp");
	expect(balanceListParam(undefined)).toBe("x1000-pvp");
});

test("a weapon's card opens its page, a subtitle's its vote or a new one", () => {
	expect(String(weaponHref("x1000", "tf_weapon_bat"))).toBe(
		"/workshop/balance/weapon/x1000/tf_weapon_bat"
	);
	expect(String(overviewHref("ff2", "45", ["a", "b"]))).toBe(
		"/workshop/balance/weapon/ff2/45"
	);
	const line = "10b/t_1_1_97941";
	expect(String(overviewHref("ma-subtitles", line, []))).toBe(
		String(suggestHref("ma-subtitles", line))
	);
	expect(String(overviewHref("ma-subtitles", line, ["64a"]))).toBe(
		"/workshop/balance/64a"
	);
	expect(String(overviewHref("ma-subtitles", line, ["64a", "64b"]))).toBe(
		String(votesHref("ma-subtitles", line))
	);
});

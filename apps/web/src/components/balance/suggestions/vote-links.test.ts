import { expect, test } from "bun:test";

import {
	balanceListParam,
	listParams,
	suggestHref,
	votesHref,
} from "./vote-links";

test("an address names its list, except the first one", () => {
	expect(String(votesHref("x1000"))).toBe("/workshop/balance");
	expect(String(votesHref("ff2", "tf_weapon_bat"))).toBe(
		"/workshop/balance?list=ff2&weapon=tf_weapon_bat"
	);
	expect(String(suggestHref("x1000", "45"))).toBe(
		"/workshop/balance/new?weapon=45"
	);
	expect(listParams("x1000-mvm")).toEqual({ list: "x1000-mvm" });
});

test("a list nobody knows is the first one", () => {
	expect(balanceListParam("x10")).toBe("x10");
	expect(balanceListParam("nope")).toBe("x1000");
	expect(balanceListParam(["ff2", "x10"])).toBe("x1000");
	expect(balanceListParam(undefined)).toBe("x1000");
});

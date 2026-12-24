// One page per thing: every tab of a template has its own address and name.
import { describe, expect, test } from "bun:test";

import { isTemplateTab, templateTabs } from "./template-tabs";

describe("template tabs", () => {
	test("the names and addresses of the issue, in order", () => {
		expect(templateTabs("t1").map((tab) => [tab.title, tab.href])).toEqual([
			["Map pool", "/admin/servers/templates/t1"],
			["Mission pool", "/admin/servers/templates/t1/mission-pool"],
			["Plugins", "/admin/servers/templates/t1/plugins"],
			["Settings", "/admin/servers/templates/t1/settings"],
			["Game modes", "/admin/servers/templates/t1/game-modes"],
			["Servers", "/admin/servers/templates/t1/servers"],
		]);
	});

	test("the map pool is no address of its own", () => {
		expect(isTemplateTab("plugins")).toBe(true);
		expect(isTemplateTab("map-pool")).toBe(false);
		expect(isTemplateTab("nope")).toBe(false);
	});
});

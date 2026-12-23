// The x1000 weapon list from titan.tf (titantf/titan#1706): the plugin reads
// its config file first and puts the website's version over it, so the server
// still has weapons when the site is away.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
	BALANCE_ATTRIBUTES_MAX,
	BALANCE_VALUE_MAX,
} from "../../packages/contracts/src/balance/lists";

const PLUGINS = join(import.meta.dir, "../../game/server/plugins");
const plugin = readFileSync(join(PLUGINS, "tf2x1000.sp"), "utf8");
const balance = readFileSync(join(PLUGINS, "tf2x1000/balance.sp"), "utf8");
const ATTRIBUTES_RE = /#define BALANCE_ATTRIBUTES (\d+)/;

describe("x1000 weapon list from titan.tf", () => {
	test("the website's list goes over the config file", () => {
		expect(plugin).toContain('#include "tf2x1000/balance.sp"');
		expect(plugin).toContain("Balance_FileRead()");
		expect(plugin).toContain("Balance_MapEnd()");
	});

	test("the plugin takes every attribute the website lets through", () => {
		expect(Number(ATTRIBUTES_RE.exec(balance)?.[1])).toBe(
			BALANCE_ATTRIBUTES_MAX
		);
		// Plugin and game read a value into char[8].
		expect(BALANCE_VALUE_MAX).toBe(7);
	});

	test("the list reaches the plugin without the API plugin's natives", () => {
		expect(plugin).toContain("Balance_MarkOptional()");
	});
});

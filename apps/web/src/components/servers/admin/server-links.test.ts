// Where each server setup page is, and where the old config addresses lead.
import { describe, expect, test } from "bun:test";

import { configHref, exceptionsHref, modeHref } from "./server-links";

const ID = "0123456789abcdef01234567";

describe("configHref", () => {
	test("each kind of config has one page", () => {
		expect(configHref("all")).toBe("/admin/servers/templates/all");
		expect(configHref(`pack-${ID}`)).toBe(modeHref(ID));
		expect(configHref(`server-${ID}`)).toBe(exceptionsHref(ID));
	});

	test("a key that is none opens the templates", () => {
		expect(configHref("nope")).toBe("/admin/servers/templates");
	});
});

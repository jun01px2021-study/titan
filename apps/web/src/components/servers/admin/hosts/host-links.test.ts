import { describe, expect, test } from "bun:test";

import { hostPartHref, hostPathOf } from "./host-links";

const ID = "64b000000000000000000001";
const BASE = `/admin/servers/hosts/${ID}`;

describe("addresses of a server's machine", () => {
	test("the console is the page itself; the other parts have their own", () => {
		expect(String(hostPartHref(ID, "console"))).toBe(BASE);
		expect(String(hostPartHref(ID, "backups"))).toBe(`${BASE}/backups`);
		expect(String(hostPartHref(ID, "files"))).toBe(`${BASE}/files`);
	});

	test("a folder or file name comes back as it was", () => {
		for (const path of [
			"cfg/sourcemod",
			"maps/a b#1?.txt",
			"cfg/100%.cfg",
			"cfg/été.txt",
		]) {
			const href = String(hostPartHref(ID, "edit", path));
			expect(href.startsWith(`${BASE}/edit/`), path).toBe(true);
			expect(href).not.toContain("?");
			expect(hostPathOf(href.slice(BASE.length + 6).split("/"))).toBe(path);
		}
	});

	test("no path is the top folder; a broken address is null", () => {
		expect(hostPathOf()).toBe("");
		expect(hostPathOf(["%E0%A4%A"])).toBeNull();
	});
});

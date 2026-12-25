import { describe, expect, test } from "bun:test";

import { sendCopy, takesBrotli, withCopies } from "./serve";

const COPIES = withCopies([
	"chunks/a.js",
	"chunks/a.js.br",
	"chunks\\b.css.br",
]);

function ask(url: string, accept?: string) {
	const headers: Record<string, unknown> = {};
	const req = { headers: { "accept-encoding": accept }, url };
	sendCopy(COPIES, req, {
		setHeader(name: string, value: unknown) {
			headers[name] = value;
			return this as never;
		},
	});
	return { headers, url: req.url };
}

describe("the Brotli copies of the site's scripts and styles", () => {
	test("a browser that takes Brotli gets the copy, under its own type", () => {
		expect(ask("/_next/static/chunks/a.js?dpl=1", "gzip, br")).toEqual({
			headers: {
				"Content-Encoding": "br",
				"Content-Type": "application/javascript; charset=UTF-8",
				Vary: "Accept-Encoding",
			},
			url: "/_next/static/chunks/a.js.br?dpl=1",
		});
		expect(ask("/_next/static/chunks/b.css", "br").headers).toMatchObject({
			"Content-Type": "text/css; charset=UTF-8",
		});
	});

	test("one that does not gets the file, kept apart in caches", () => {
		expect(ask("/_next/static/chunks/a.js", "gzip")).toEqual({
			headers: { Vary: "Accept-Encoding" },
			url: "/_next/static/chunks/a.js",
		});
	});

	test("a file without a copy, and every page, stays as it is", () => {
		for (const url of ["/_next/static/chunks/c.js", "/forum", "/a.js"]) {
			expect(ask(url, "br")).toEqual({ headers: {}, url });
		}
	});

	test("reads what the browser says it takes", () => {
		expect(takesBrotli("gzip, deflate, br, zstd")).toBe(true);
		expect(takesBrotli("br;q=0.5")).toBe(true);
		expect(takesBrotli("gzip, br;q=0")).toBe(false);
		expect(takesBrotli("gzip, brotli")).toBe(false);
		expect(takesBrotli(undefined)).toBe(false);
	});
});

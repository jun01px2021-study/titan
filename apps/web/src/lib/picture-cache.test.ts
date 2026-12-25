import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
	MIXED_FOLDERS,
	PICTURE_CACHE,
	PICTURE_ONLY_FOLDERS,
	PICTURE_SOURCES,
} from "./picture-cache";

const PUBLIC = join(import.meta.dir, "../../public");
const APP = join(import.meta.dir, "../app");
const PICTURE = /\.(?:avif|gif|jpe?g|png|svg|webp)$/;
/** Versioned folders, kept a year by their own rule in next.config.ts. */
const VERSIONED = ["badges-3d", "trophies-3d"];

const ANY_PATH = /\/:\w+\*$/;
const MAX_AGE = /\bmax-age=(\d+)/;
const EDGE_AGE = /\bs-maxage=(\d+)/;
const CDN_HEADER = /CDN-Cache-Control/i;
const NAMED = /:\w+\(/g;
const PAGE_FILE = /(?:^|\/)(?:page|route)\.tsx?$/;
/** A folder of app/ that is not in the address: `(site)`. */
const ROUTE_GROUP = /(?:^|\/)\([^/()]+\)(?=\/|$)/g;
/** A part of the address that takes any name: `[id]`, `[...path]`. */
const ANY_NAME = /\[+[^\]]+\]+/g;
/** A source as the RegExp Next makes of it (`:name(re)` and `:path*`). */
const matchers = PICTURE_SOURCES.map(
	(source) =>
		new RegExp(`^${source.replace(ANY_PATH, "(?:/.+)?").replace(NAMED, "(")}$`)
);
const kept = (path: string) => matchers.filter((m) => m.test(path)).length;

describe("the cache of the site's own pictures (#1459)", () => {
	test("covers every folder of public/ that has pictures, once", () => {
		for (const { name } of readdirSync(PUBLIC, { withFileTypes: true }).filter(
			(entry) => entry.isDirectory() && !VERSIONED.includes(entry.name)
		)) {
			for (const file of readdirSync(join(PUBLIC, name), {
				encoding: "utf8",
				recursive: true,
			})) {
				if (PICTURE.test(file)) {
					const path = `/${name}/${file.replaceAll("\\", "/")}`;
					expect(`${path} ${kept(path)}`).toBe(`${path} 1`);
				}
			}
		}
	});

	test("leaves out pages, data and downloads in the same folders", () => {
		for (const path of [
			"/arcade",
			"/arcade/climb",
			"/servers/a-server",
			"/launcher",
			"/brand/kit/titan-brand-kit.zip",
			"/sw.js",
			"/u/art/x.png",
		]) {
			expect(kept(path)).toBe(0);
		}
	});

	// Such a page answers for a missing picture too, and its "not found" answer
	// keeps this header, so Cloudflare would show one visitor's page to others.
	test("leaves out every page that takes any name (#2042)", () => {
		const pages = readdirSync(APP, { encoding: "utf8", recursive: true })
			.map((file) => file.replaceAll("\\", "/"))
			.filter((file) => PAGE_FILE.test(file) && file.includes("["))
			.map((file) => file.replace(PAGE_FILE, "").replace(ROUTE_GROUP, ""))
			.map((path) => `/${path.replace(ANY_NAME, "x.png")}`.replace("//", "/"));
		expect(pages).toContain("/servers/x.png");
		expect(pages).toContain("/events/x.png");
		expect(pages.filter((path) => kept(path) > 0)).toEqual([]);
	});

	test("Cloudflare asks again sooner than browsers do", () => {
		const seconds = (age: RegExp) =>
			Number(age.exec(PICTURE_CACHE)?.[1] ?? Number.NaN);
		expect(seconds(EDGE_AGE)).toBeLessThanOrEqual(600);
		expect(seconds(EDGE_AGE)).toBeLessThan(seconds(MAX_AGE));
	});

	// Next.js leaves it on the "not found" page, so Cloudflare would keep that
	// page in the picture's place.
	test("no path rule sets a CDN header", () => {
		const config = readFileSync(
			join(import.meta.dir, "../../next.config.ts"),
			"utf8"
		);
		expect(config).not.toMatch(CDN_HEADER);
	});

	test("is never immutable: the names stay when a picture changes", () => {
		expect(PICTURE_CACHE).not.toContain("immutable");
		expect(new Set([...PICTURE_ONLY_FOLDERS, ...MIXED_FOLDERS]).size).toBe(
			PICTURE_ONLY_FOLDERS.length + MIXED_FOLDERS.length
		);
	});
});

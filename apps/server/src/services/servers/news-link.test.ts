import { describe, expect, test } from "bun:test";

import { newsPostRef } from "./news-link";

const SITE = "https://titan.tf";
const POST = "64b7f0c2a1b2c3d4e5f60718";

describe("newsPostRef (#341)", () => {
	test("a blog post, patch note or activity post of the site", () => {
		expect(newsPostRef(`${SITE}/blog/${POST}`, SITE)).toEqual({
			id: POST,
			kind: "blog",
		});
		expect(newsPostRef(`${SITE}/blog/412`, SITE)).toEqual({
			id: "412",
			kind: "blog",
		});
		expect(newsPostRef(`${SITE}/patches/2.5`, SITE)).toEqual({
			kind: "patch",
			number: "2.5",
		});
		expect(newsPostRef(`${SITE}/activity/${POST}`, SITE)).toEqual({
			id: POST,
			kind: "post",
		});
	});

	test("an update by its address, which ends in its day (#1962)", () => {
		for (const slug of ["new-map-2026-12-24", "new-map-2026-12-24-2"]) {
			expect(newsPostRef(`${SITE}/updates/${slug}`, SITE)).toEqual({
				kind: "update",
				slug,
			});
		}
	});

	test("www, http, a trailing slash, a query and a hash still match", () => {
		expect(newsPostRef(`http://www.titan.tf/blog/${POST}/`, SITE)).toEqual({
			id: POST,
			kind: "blog",
		});
		expect(newsPostRef(`${SITE}/patches/2.1.9?from=game#notes`, SITE)).toEqual({
			kind: "patch",
			number: "2.1.9",
		});
		expect(
			newsPostRef(`https://TITAN.tf/activity/${POST}`, "https://www.titan.tf/")
		).toEqual({ id: POST, kind: "post" });
	});

	test("other sites, other pages and bad links have nothing to like", () => {
		for (const link of [
			"",
			"sm_store",
			"not a url",
			`https://example.com/blog/${POST}`,
			`https://titan.tf.example.com/blog/${POST}`,
			`ftp://titan.tf/blog/${POST}`,
			`${SITE}/blog`,
			`${SITE}/blog/new`,
			`${SITE}/blog/hello-world`,
			`${SITE}/blog/${POST}/edit`,
			`${SITE}/patches/new`,
			`${SITE}/activity/123`,
			`${SITE}/updates`,
			`${SITE}/updates/news`,
			`${SITE}/updates/rss.xml`,
			`${SITE}/market/posts/${POST}`,
		]) {
			expect(newsPostRef(link, SITE)).toBeNull();
		}
	});

	test("a site origin that is not a URL matches nothing", () => {
		expect(newsPostRef(`${SITE}/blog/${POST}`, "")).toBeNull();
	});
});

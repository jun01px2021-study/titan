/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { legendPicture } from "@/components/legends/legend-picture";
import { thumbLayers } from "../widget-card";
import { DEFAULT_EVENT_BANNER, eventThumb } from "./events";

describe("event pictures (#977)", () => {
	test("an event with a banner shows its own", () => {
		expect(eventThumb({ banner: "https://cdn.titan.tf/e/1.webp" })).toBe(
			"https://cdn.titan.tf/e/1.webp"
		);
	});

	test("a banner on imgur is its small copy there (#1459)", () => {
		expect(eventThumb({ banner: " https://i.imgur.com/biocuzN.jpeg " })).toBe(
			"https://i.imgur.com/biocuzN_d.webp?maxwidth=160&fidelity=grand"
		);
	});

	test("an event without a banner shows the shared default", () => {
		expect(eventThumb({ banner: "" })).toBe(DEFAULT_EVENT_BANNER);
		expect(eventThumb({ banner: "   " })).toBe(DEFAULT_EVENT_BANNER);
	});

	test("the default is a site file", () => {
		expect(DEFAULT_EVENT_BANNER).toBe("/events/default-banner.webp");
	});
});

describe("legend pictures (#977)", () => {
	test("the legend's own art first", () => {
		expect(
			legendPicture({ art: "https://cdn.titan.tf/l.webp", className: "spy" })
		).toBe("https://cdn.titan.tf/l.webp");
	});

	test("else its class portrait", () => {
		expect(legendPicture({ art: null, className: "spy" })).toBe(
			"/art/classes/spy-red.webp"
		);
	});

	test("else nothing (the tile shows its mark)", () => {
		expect(legendPicture({ art: null, className: null })).toBeNull();
	});
});

describe("picture layers (#977)", () => {
	test("a banner keeps the default image under it, for dead links", () => {
		expect(thumbLayers("https://x.test/a.jpg", DEFAULT_EVENT_BANNER)).toBe(
			`url("https://x.test/a.jpg"), url("${DEFAULT_EVENT_BANNER}")`
		);
	});

	test("the default alone, or no fallback, is one layer", () => {
		expect(thumbLayers(DEFAULT_EVENT_BANNER, DEFAULT_EVENT_BANNER)).toBe(
			`url("${DEFAULT_EVENT_BANNER}")`
		);
		expect(thumbLayers("/a b.png")).toBe('url("/a%20b.png")');
	});
});

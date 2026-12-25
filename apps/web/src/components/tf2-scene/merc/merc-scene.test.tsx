/// <reference types="bun" />
// What the merc scene shows before its map is there (#2037).
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { MercScene } from "./merc-scene";

const SPRITE = "https://cdn.test/sprite.png";
const SCENE_CANVAS = /<canvas class="[^"]*invisible/;
const canvases = (html: string) => html.split("<canvas").length - 1;

describe("the merc scene before its map is loaded", () => {
	test("an emote or AFK sprite shows its picture", () => {
		const html = renderToStaticMarkup(
			<MercScene emote={SPRITE} trail={{ color: "", type: 0 }} />
		);
		expect(html).toContain(`src="${SPRITE}"`);
		expect(html).toMatch(SCENE_CANVAS);
	});

	test("a trail item shows its flat strip", () => {
		const html = renderToStaticMarkup(
			<MercScene trail={{ color: "", sprite: SPRITE, type: 1 }} />
		);
		expect(canvases(html)).toBe(2);
		expect(html).toMatch(SCENE_CANVAS);
	});

	test("a Titan+ trail has no picture to show", () => {
		const html = renderToStaticMarkup(
			<MercScene trail={{ color: "#ff0000", type: 1 }} />
		);
		expect(canvases(html)).toBe(1);
		expect(html).toMatch(SCENE_CANVAS);
	});
});
